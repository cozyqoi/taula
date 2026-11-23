import "dotenv/config";
import { randomUUID, createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { verifyPassword } from "better-auth/crypto";

type Fixture = { name: string; email: string; password: string; id?: string; cookie?: string };
type State = { createdAt: string; secretFingerprint: string; existing: {id:string; fingerprint:string}[]; users: Record<"tourist"|"admin"|"guide",Fixture>; checks: string[]; restartVerified?: boolean };
const location = ".auth-test/permanent-accounts.json";
const base = process.env.BETTER_AUTH_URL ?? "";
const connection = new URL(process.env.DATABASE_URL ?? "");
if (!["127.0.0.1","localhost"].includes(connection.hostname) || connection.pathname !== "/taula" ||
    !["http://localhost:3000","http://127.0.0.1:3000"].includes(base)) {
  throw new Error("This check is restricted to the configured local TAULA database and server.");
}
const db = new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000})});
const fingerprint = (value:unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
let state:State;
let ownsState=false;
async function save() { await writeFile(location,JSON.stringify(state,null,2)+"\n",{mode:0o600}); }
function check(condition:unknown,message:string) {
  if(!condition) throw new Error("CHECK FAILED: "+message);
  state.checks.push(message);
  console.log("PASS "+message);
}
async function request(path:string,cookie="",body?:object) {
  return fetch(base+path,{method:body?"POST":"GET",headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,redirect:"manual"});
}
const cookieOf = (response:Response) => response.headers.getSetCookie().map(value=>value.split(";")[0]).join("; ");
async function login(user:Fixture) {
  await new Promise(resolve=>setTimeout(resolve,11000));
  const response=await request("/api/auth/sign-in/email","",{email:user.email,password:user.password});
  check(response.ok,"successful login for "+user.name);
  user.cookie=cookieOf(response); await save();
}
async function forbiddenPage(path:string,cookie:string,destination:string) {
  const response=await request(path,cookie), html=await response.text();
  return (response.status===307&&response.headers.get("location")?.includes(destination)) ||
    (response.status===200&&html.includes("NEXT_REDIRECT")&&html.includes(destination));
}
async function action(cookie:string,userId:string) {
  const manifest=JSON.parse(await readFile(".next/server/server-reference-manifest.json","utf8"));
  const entry=Object.entries(manifest.node).find(([,item])=>(item as {exportedName?:string}).exportedName==="assignGuide");
  if(!entry) throw new Error("Current production build is required.");
  const form=new FormData(); form.set("_1_userId",userId); form.set("_1_role","Admin"); form.set("0",JSON.stringify(["","$K1"]));
  return fetch(base+"/admin",{method:"POST",headers:{Origin:base,Cookie:cookie,"Next-Action":entry[0]},body:form,redirect:"manual"});
}
async function existingUnchanged() {
  for (const before of state.existing) {
    const current=await db.user.findUnique({where:{id:before.id},select:{id:true,name:true,email:true,role:true,createdAt:true}});
    check(!!current&&fingerprint(current)===before.fingerprint,"pre-existing account preserved");
  }
}
try {
  const phase=process.argv[2];
  if(phase==="prepare") {
    // Exclusive creation prevents overwriting previously saved local demo credentials.
    const suffix=Date.now()+"-"+randomUUID().slice(0,8);
    const rows=await db.user.findMany({select:{id:true,name:true,email:true,role:true,createdAt:true}});
    state={createdAt:new Date().toISOString(),secretFingerprint:fingerprint(process.env.BETTER_AUTH_SECRET),
      existing:rows.map(row=>({id:row.id,fingerprint:fingerprint(row)})),checks:[],
      users:Object.fromEntries(["tourist","admin","guide"].map(role=>[role,{
        name:"DEMO TAULA "+role,email:"taula-demo-"+role+"-"+suffix+"@example.com",password:randomUUID()+randomUUID()
      }])) as State["users"]};
    await mkdir(".auth-test",{recursive:true});
    await writeFile(location,JSON.stringify(state,null,2)+"\n",{flag:"wx",mode:0o600});
    ownsState=true;
    check((await request("/api/profile")).status===401,"guest profile is denied");
    check((await request("/api/admin/users")).status===401,"guest admin data is denied");
    for(const user of Object.values(state.users)) {
      const response=await request("/api/auth/sign-up/email","",{name:user.name,email:user.email,password:user.password});
      check(response.ok,"registration for "+user.name);
      const data=await response.json(); user.id=data.user.id; user.cookie=cookieOf(response); await save();
      const row=await db.user.findUniqueOrThrow({where:{id:user.id}});
      check(row.role==="Tourist","ordinary registration assigns only Tourist");
      const account=await db.account.findFirstOrThrow({where:{userId:user.id}});
      check(!!account.password&&account.password!==user.password&&await verifyPassword({hash:account.password,password:user.password}),"password is a valid secure hash");
      await new Promise(resolve=>setTimeout(resolve,11000));
    }
    const user=state.users.tourist;
    check((await request("/api/admin/users",user.cookie)).status===403,"Tourist admin data is denied");
    check(await forbiddenPage("/admin",user.cookie!,"notice=forbidden"),"Tourist admin page is denied");
    check(await forbiddenPage("/guide",user.cookie!,"notice=forbidden"),"Tourist guide page is denied");
    const oldCookie=user.cookie!;
    check((await request("/api/auth/sign-out",oldCookie,{})).ok,"Tourist logout succeeds");
    check((await request("/api/profile",oldCookie)).status===401,"logged-out session cannot be reused");
    const wrong=await request("/api/auth/sign-in/email","",{email:user.email,password:"incorrect-local-check-password"});
    check(wrong.status===401,"wrong password is rejected");
    await login(user);
    const profile=await (await request("/api/profile?userId="+state.users.admin.id,user.cookie)).json();
    check(profile.id===user.id&&!profile.password&&!profile.accounts,"profile is restricted to the current user");
    await existingUnchanged();
    await save();
    console.log("Prepared 3 persistent demo accounts. Their credentials are saved only in the ignored local file.");
    console.log("Admin candidate email: "+state.users.admin.email);
  } else {
    state=JSON.parse(await readFile(location,"utf8")); ownsState=true;
    const {tourist,admin,guide}=state.users;
    check(fingerprint(process.env.BETTER_AUTH_SECRET)===state.secretFingerprint,"authorization secret is unchanged");
    if(phase==="roles") {
      const operator=await db.user.findUniqueOrThrow({where:{id:admin.id}});
      check(operator.role==="Admin","existing local bootstrap command assigned Admin");
      check((await request("/admin",admin.cookie)).ok,"Admin dashboard is available");
      check((await request("/api/admin/users",admin.cookie)).ok,"Admin data is available");
      const response=await action(admin.cookie!,guide.id!);
      check((await response.text()).includes("saved"),"Admin assigns Guide using protected server action");
      check((await db.user.findUniqueOrThrow({where:{id:guide.id}})).role==="Guide","Guide assignment is persisted and ignores injected Admin role");
    } else if(phase==="after-restart") {
      for(const [key,user] of Object.entries(state.users)) {
        const profile=await (await request("/api/profile",user.cookie)).json();
        check(profile.id===user.id,"server session survives application restart for "+key);
        const expected={tourist:"Tourist",admin:"Admin",guide:"Guide"}[key];
        check(profile.role===expected,"role survives application restart for "+key);
        await login(user);
      }
      check((await request("/account",tourist.cookie)).ok,"Tourist account is available after restart");
      check((await request("/admin",admin.cookie)).ok,"Admin dashboard is available after restart");
      check((await request("/guide",guide.cookie)).ok,"Guide dashboard is available after restart");
      check(await forbiddenPage("/guide",admin.cookie!,"notice=forbidden"),"Admin cannot impersonate a Guide");
      for(const [key,user] of [["Tourist",tourist],["Guide",guide]] as const) {
        check((await request("/api/admin/users",user.cookie)).status===403,key+" cannot read admin data");
        check(await forbiddenPage("/admin",user.cookie!,"notice=forbidden"),key+" cannot open admin page");
        const response=await action(user.cookie!,tourist.id!);
        check((await response.text()).includes("forbidden"),key+" cannot invoke role assignment directly");
      }
      const guestAction=await action("",tourist.id!);
      check((await guestAction.text()).includes("forbidden"),"guest cannot invoke role assignment");
      check((await db.user.findUniqueOrThrow({where:{id:tourist.id}})).role==="Tourist","denied role mutations leave Tourist unchanged");
      check(await forbiddenPage("/account","","/login"),"guest is redirected to login");
      state.restartVerified=true;
    } else throw new Error("Use prepare, roles or after-restart.");
    await existingUnchanged();
    await save();
    console.log("Completed phase: "+phase+". Persistent checks recorded: "+state.checks.length+". No accounts or data were deleted.");
  }
} catch (error) {
  if(ownsState) await save().catch(()=>{});
  const message=error instanceof Error?error.message:"";
  // Never log raw database/HTTP exceptions, request payloads, passwords or URLs.
  console.error(message.startsWith("CHECK FAILED:")?message:"Local verification did not finish. Credentials and detailed errors were suppressed; existing data was preserved.");
  process.exitCode=1;
} finally {await db.$disconnect();}
