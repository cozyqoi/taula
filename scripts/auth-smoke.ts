import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { verifyPassword } from "better-auth/crypto";

// Uses real HTTP + PostgreSQL. Only accounts created by this run are removed.
const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const db = new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL})});
const prefix = "taula-test-"+randomUUID();
const password = randomUUID()+"!Aa9";
const ids:string[]=[];
let checks=0;
function check(value:unknown,message:string) { assert.ok(value,message); checks++; console.log("PASS "+message); }
async function request(path:string,cookie="",body?:object) {
return fetch(base+path,{method:body?"POST":"GET",headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,redirect:"manual"});
}
function cookieOf(response:Response) { return response.headers.getSetCookie().map(v=>v.split(";")[0]).join("; "); }
async function signUp(suffix:string,extra:object={}) {
await new Promise(resolve=>setTimeout(resolve,11000)); // Respect the library signup rate limit.
const response=await request("/api/auth/sign-up/email","",{name:"TAULA test "+suffix,email:prefix+"-"+suffix+"@example.com",password,...extra});
check(response.ok,"registration "+suffix);
const data=await response.json(); ids.push(data.user.id);
return {id:data.user.id,email:data.user.email,cookie:cookieOf(response)};
}
async function action(cookie:string,userId:string) {
const manifest=JSON.parse(await readFile(".next/server/server-reference-manifest.json","utf8"));
const entry=Object.entries(manifest.node).find(([,value])=>(value as {exportedName?:string}).exportedName==="assignGuide");
assert.ok(entry,"assignGuide action is in production manifest");
const form=new FormData(); form.set("_1_userId",userId); form.set("0",JSON.stringify(["","$K1"]));
return fetch(base+"/admin",{method:"POST",headers:{Origin:base,Cookie:cookie,"Next-Action":entry[0]},body:form,redirect:"manual"});
}
try {
check((await request("/api/profile")).status===401,"guest cannot read profile");
check((await request("/api/admin/users")).status===401,"guest cannot read admin data");
for(const page of ["/account","/guide","/admin"]) {
const res=await request(page); const html=await res.text(); check((res.status===307&&res.headers.get("location")==="/login")||(res.status===200&&html.includes("NEXT_REDIRECT")&&html.includes("/login")),"guest is redirected from "+page);
}
const forged=await request("/api/auth/sign-up/email","",{name:"Escalation probe",email:prefix+"-forged@example.com",password,role:"Admin"});
if(forged.ok) { const data=await forged.json(); ids.push(data.user.id); check((await db.user.findUniqueOrThrow({where:{id:data.user.id}})).role==="Tourist","forged Admin role is ignored"); }
else check(forged.status>=400&&forged.status<500,"forged Admin role is rejected");
const tourist=await signUp("tourist");
const other=await signUp("other");
const operator=await signUp("operator");
const guide=await signUp("guide");
const stored=await db.account.findFirstOrThrow({where:{userId:tourist.id}});
check(!!stored.password&&stored.password!==password,"password is not stored as plaintext");
check(await verifyPassword({hash:stored.password!,password}),"password hash verifies with library scrypt");
check((await request("/api/profile",tourist.cookie)).ok,"registration creates a working server session");
const own=await (await request("/api/profile?userId="+other.id,tourist.cookie)).json();
check(own.id===tourist.id&&own.email===tourist.email&&!own.password&&!own.accounts,"profile ignores a foreign user ID and exposes only own safe fields");
check((await request("/api/admin/users",tourist.cookie)).status===403,"tourist cannot read administrative data");
for(const page of ["/admin","/guide"]) {
const res=await request(page,tourist.cookie);
const html=await res.text(); check((res.status===307&&res.headers.get("location")?.includes("notice=forbidden"))||(res.status===200&&html.includes("NEXT_REDIRECT")&&html.includes("notice=forbidden")),"tourist denied "+page);
}
let result=await action(tourist.cookie,other.id);
check((await result.text()).includes("forbidden"),"direct server action denies Tourist");
check((await db.user.findUniqueOrThrow({where:{id:other.id}})).role==="Tourist","denied action does not change role");
result=await action("",other.id);
check((await result.text()).includes("forbidden"),"direct server action denies guest");
const update=await request("/api/auth/update-user",tourist.cookie,{role:"Admin",name:"TAULA test tourist"});
check(update.status<500&&(await db.user.findUniqueOrThrow({where:{id:tourist.id}})).role==="Tourist","update-user cannot escalate role");
const wrong=await request("/api/auth/sign-in/email","",{email:tourist.email,password:"a-wrong-password"});
check(wrong.status===401,"incorrect password is rejected");
const duplicate=await request("/api/auth/sign-up/email","",{name:"Duplicate",email:tourist.email,password});
check(!duplicate.ok,"duplicate registration rejected");
const cross=await fetch(base+"/api/auth/sign-out",{method:"POST",headers:{Origin:"https://untrusted.example",Cookie:tourist.cookie,"Content-Type":"application/json"},body:"{}"});
check(cross.status===403,"cross-origin mutation rejected");
const logout=await request("/api/auth/sign-out",tourist.cookie,{});
check(logout.ok,"logout works");
check((await request("/api/profile",tourist.cookie)).status===401,"old session cannot be replayed after logout");
const again=await request("/api/auth/sign-in/email","",{email:tourist.email.toUpperCase(),password});
check(again.ok,"repeat login works with normalized email");
check((await request("/api/profile",cookieOf(again))).ok,"repeat login restores own profile");
await db.user.update({where:{id:operator.id},data:{role:"Admin"}});
check((await request("/admin",operator.cookie)).ok,"Admin can open protected dashboard");
check((await request("/api/admin/users",operator.cookie)).ok,"Admin can read administrative data");
result=await action(operator.cookie,guide.id);
check((await result.text()).includes("saved"),"Admin can assign Guide through server action");
check((await db.user.findUniqueOrThrow({where:{id:guide.id}})).role==="Guide","Guide assignment persists");
check((await request("/guide",guide.cookie)).ok,"Guide can open protected dashboard without another login");
check((await request("/api/admin/users",guide.cookie)).status===403,"Guide cannot read admin data");
result=await action(guide.cookie,other.id);
check((await result.text()).includes("forbidden"),"Guide cannot assign roles");
await db.user.update({where:{id:operator.id},data:{role:"Tourist"}});
check((await request("/api/admin/users",operator.cookie)).status===403,"role revocation takes effect on existing session");
console.log("Completed "+checks+" checks.");
} finally {
await db.user.deleteMany({where:{id:{in:ids}}});
await db.$disconnect();
}
