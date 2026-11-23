import "dotenv/config";
import {readFile,writeFile} from "node:fs/promises";
import {createHash,randomUUID} from "node:crypto";
import {spawnSync} from "node:child_process";
import {Client} from "pg";
import {verifyPassword} from "better-auth/crypto";
import {MIN_PASSWORD_LENGTH,MAX_PASSWORD_LENGTH,isValidPasswordLength} from "../lib/password-policy";
const base=process.env.BETTER_AUTH_URL!;
const localTarget=(() => { try { const dbUrl=new URL(process.env.DATABASE_URL??""); const appUrl=new URL(base); return ["localhost","127.0.0.1","[::1]"].includes(dbUrl.hostname) && dbUrl.pathname==="/taula" && dbUrl.port==="5432" && ["localhost","127.0.0.1","[::1]"].includes(appUrl.hostname); } catch { return false; } })();
if(!localTarget || process.env.TAULA_LOCAL_DEMO_ENABLED!=="true" || process.env.NODE_ENV==="production") throw new Error("Demo checks require the explicit local demo setting and local TAULA database.");
const client=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000});
const checks:string[]=[];
function check(value:unknown,label:string) {if(!value) throw new Error("CHECK FAILED: "+label);checks.push(label);console.log("PASS "+label);}
const fingerprint=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
type User={id:string;email:string;password:string;name:string;cookie?:string};
async function request(path:string,cookie="",body?:object) {
return fetch(base+path,{method:body?"POST":"GET",headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,redirect:"manual"});
}
const cookieOf=(res:Response)=>res.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
async function login(user:User,label:string) {
await new Promise(resolve=>setTimeout(resolve,11000));
const res=await request("/api/auth/sign-in/email","",{email:user.email,password:user.password});
check(res.ok,label+" can log in");user.cookie=cookieOf(res);
const profile=await(await request("/api/profile",user.cookie)).json();
check(profile.id===user.id,label+" sees own profile");
return profile;
}
async function denied(path:string,cookie:string,target="notice=forbidden") {
const res=await request(path,cookie);const body=await res.text();
return res.status===307&&res.headers.get("location")?.includes(target)||res.status===200&&body.includes("NEXT_REDIRECT")&&body.includes(target);
}
async function action(cookie:string,id:string) {
const m=JSON.parse(await readFile(".next/server/server-reference-manifest.json","utf8"));
const entry=Object.entries(m.node).find(([,v])=>(v as {exportedName?:string}).exportedName==="assignGuide");
if(!entry)throw new Error("Production action manifest missing.");
const data=new FormData();data.set("_1_userId",id);data.set("0",JSON.stringify(["","$K1"]));
return fetch(base+"/admin",{method:"POST",headers:{Origin:base,Cookie:cookie,"Next-Action":entry[0]},body:data,redirect:"manual"});
}
const seed=(env:NodeJS.ProcessEnv=process.env)=>spawnSync(process.execPath,["node_modules/tsx/dist/cli.mjs","scripts/prepare-local-demo.ts"],{encoding:"utf8",env});
try {
await client.connect();
const state=JSON.parse(await readFile(".auth-test/permanent-accounts.json","utf8"));
const users=state.users as Record<"admin"|"guide"|"tourist",User>;
const before=JSON.parse(await readFile(".auth-test/before-simple-demo.json","utf8"));
check(MIN_PASSWORD_LENGTH===8&&MAX_PASSWORD_LENGTH===128,"shared policy is 8..128");
check(!isValidPasswordLength("1234567")&&isValidPasswordLength("12345678")&&isValidPasswordLength("x".repeat(128))&&!isValidPasswordLength("x".repeat(129)),"shared length boundaries");
check(seed({...process.env,TAULA_LOCAL_DEMO_ENABLED:"false"}).status!==0,"demo command requires explicit opt-in");
check(seed({...process.env,NODE_ENV:"production"}).status!==0,"demo command refuses production mode");
const demoIds=Object.values(users).map(u=>u.id);
const snapshot=async()=>fingerprint((await client.query('SELECT u.*,a.id AS account_id,a.password,a."updatedAt" AS account_updated FROM "User" u JOIN "Account" a ON a."userId"=u.id WHERE u.id = ANY($1::text[]) ORDER BY u.id,a.id',[demoIds])).rows);
const initial=await snapshot();
check(seed().status===0,"demo command can be repeated");
check(await snapshot()===initial,"repeat preserves demo IDs, password hashes and existing account fields");
const count=await client.query('SELECT count(*)::int AS count FROM "User" WHERE email = ANY($1::text[])',[Object.values(users).map(u=>u.email)]);
check(count.rows[0].count===3,"exactly three named demo accounts without duplicates");

const manifestPath=".auth-test/local-demo-manifest.json";
const manifestText=await readFile(manifestPath,"utf8");
try {
const collision=JSON.parse(manifestText);collision.users["admin@example.com"]="not-an-owned-demo-id";
await writeFile(manifestPath,JSON.stringify(collision));
const result=seed();
check(result.status!==0&&result.stderr.includes("Email collision"),"unrecognized email collision is reported before changes");
check(await snapshot()===initial,"collision attempt changes no demo data");
} finally {await writeFile(manifestPath,manifestText);}

const email="taula-password-boundary-"+randomUUID()+"@example.com";
const seven=await request("/api/auth/sign-up/email","",{name:"DEMO password boundary",email,password:"1234567"});
check(seven.status===400&&(await seven.json()).code==="PASSWORD_TOO_SHORT","server rejects 7 characters");
const tooLong=await request("/api/auth/sign-up/email","",{name:"DEMO password boundary",email,password:"x".repeat(129)});
check(tooLong.status===400&&(await tooLong.json()).code==="PASSWORD_TOO_LONG","server rejects 129 characters");
const eight=await request("/api/auth/sign-up/email","",{name:"DEMO password boundary",email,password:"12345678",role:"Admin"});
check(eight.ok,"server accepts an 8-character visitor registration");
const visitor=await eight.json();const visitorCookie=cookieOf(eight);
check(visitor.user.role==="Tourist","visitor cannot choose Admin during registration");
const max=await request("/api/auth/change-password",visitorCookie,{currentPassword:"12345678",newPassword:"x".repeat(128)});
check(max.ok,"server accepts a 128-character password");
const restore=await request("/api/auth/change-password",visitorCookie,{currentPassword:"x".repeat(128),newPassword:"12345678"});
check(restore.ok,"normal password check allows restoring boundary-test password");
await writeFile(".auth-test/password-boundary-account.json",JSON.stringify({id:visitor.user.id,name:"DEMO password boundary",email,password:"12345678"},null,2)+"\n",{mode:0o600});

for(const [key,user] of Object.entries(users)) {
const profile=await login(user,key);
check(profile.role===({admin:"Admin",guide:"Guide",tourist:"Tourist"} as Record<string,string>)[key],key+" has correct role");
const account=(await client.query('SELECT password FROM "Account" WHERE "userId"=$1 AND "providerId"=\'credential\'',[user.id])).rows[0];
check(account.password!=="12345678"&&await verifyPassword({hash:account.password,password:"12345678"}),key+" password is securely hashed");
}
check((await request("/admin",users.admin.cookie)).ok,"Admin can open admin dashboard");
check((await request("/api/admin/users",users.admin.cookie)).ok,"Admin can read admin data");
check((await request("/guide",users.guide.cookie)).ok,"Guide can open guide dashboard");
check((await request("/account",users.tourist.cookie)).ok,"Tourist can open own account");
for(const key of ["guide","tourist"] as const) {
check((await request("/api/admin/users",users[key].cookie)).status===403,key+" cannot read admin data");
check(await denied("/admin",users[key].cookie!),key+" cannot open admin dashboard");
const response=await action(users[key].cookie!,users.tourist.id);
check((await response.text()).includes("forbidden"),key+" cannot assign roles");
}
check(await denied("/guide",users.tourist.cookie!),"Tourist cannot open guide dashboard");
const foreign=await(await request("/api/profile?userId="+users.admin.id,users.tourist.cookie)).json();
check(foreign.id===users.tourist.id&&!foreign.password,"foreign profile ID is ignored");
const oldCookie=users.tourist.cookie!;
check((await request("/api/auth/sign-out",oldCookie,{})).ok,"demo logout works");
check((await request("/api/profile",oldCookie)).status===401,"logged-out demo session is invalid");
const wrong=await request("/api/auth/sign-in/email","",{email:users.tourist.email,password:"87654321"});
check(wrong.status===401,"wrong 8-character password is rejected");
await login(users.tourist,"tourist repeat login");

const previous=JSON.parse(await readFile(state.previousAccounts,"utf8"));
for(const [key,user] of Object.entries(previous.users) as [string,User][]) {await login(user,"previous "+key);}
for(const row of before.users) {
const current=(await client.query('SELECT * FROM "User" WHERE id=$1',[row.id])).rows[0];
check(current&&fingerprint(current)===row.fingerprint,"pre-existing user fields preserved");
}
for(const row of before.accounts) {
const current=(await client.query('SELECT * FROM "Account" WHERE id=$1',[row.id])).rows[0];
check(current&&fingerprint(current)===row.fingerprint,"pre-existing credentials preserved");
}
check(fingerprint(process.env.BETTER_AUTH_SECRET)===before.secretFingerprint,"authorization secret preserved");
check(fingerprint(process.env.DATABASE_URL)===before.databaseFingerprint,"PostgreSQL connection and password preserved");
const final=JSON.parse(await readFile(".auth-test/permanent-accounts.json","utf8"));
for(const key of ["admin","guide","tourist"] as const) final.users[key].cookie=users[key].cookie;
final.checks=checks;final.verifiedAt=new Date().toISOString();
await writeFile(".auth-test/permanent-accounts.json",JSON.stringify(final,null,2)+"\n",{mode:0o600});
console.log("Completed "+checks.length+" checks. No accounts were deleted.");
} catch(error) {
const message=error instanceof Error?error.message:"";
console.error(message.startsWith("CHECK FAILED:")?message:"Local demo checks did not finish. Sensitive details suppressed.");
process.exitCode=1;
} finally {await client.end();}
