import "dotenv/config";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { constants } from "node:fs";
import { createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Role } from "../generated/prisma/client";
import { verifyPassword } from "better-auth/crypto";
import { createAuth } from "../lib/auth-config";

const fingerprint = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const path = ".auth-test/local-demo-manifest.json";
const accountsPath = ".auth-test/permanent-accounts.json";
type Manifest = { databaseFingerprint: string; users: Record<string,string>; previousAccounts?: string };
const demos: { key:"admin"|"guide"|"tourist"; name:string; email:string; password:string; role:Role }[] = [
  { key:"admin", name:"admin", email:"admin@example.com", password:"12345678", role:"Admin" },
  { key:"guide", name:"guide", email:"guide@example.com", password:"12345678", role:"Guide" },
  { key:"tourist", name:"tourist", email:"tourist@example.com", password:"12345678", role:"Tourist" },
];
const safe = (message:string) => Object.assign(new Error(message), {safe:true});
let db:PrismaClient|undefined;
try {
  // This command alone reads the opt-in. Normal application startup never imports it.
  if(process.env.TAULA_LOCAL_DEMO_ENABLED!=="true" || process.env.NODE_ENV==="production") {
    throw safe("Local demos are disabled. Set TAULA_LOCAL_DEMO_ENABLED=true in your ignored .env; do not use NODE_ENV=production.");
  }
  const url=new URL(process.env.DATABASE_URL??"");
  if(!["localhost","127.0.0.1","[::1]"].includes(url.hostname) || url.port!=="5432" ||
     url.pathname!=="/taula" || !["postgresql:","postgres:"].includes(url.protocol)) {
    throw safe("Local demo preparation is restricted to the permanent local TAULA database on port 5432.");
  }
  const base=new URL(process.env.BETTER_AUTH_URL??"");
  if(!["localhost","127.0.0.1","[::1]"].includes(base.hostname)) throw safe("BETTER_AUTH_URL must be local.");
  const databaseFingerprint=fingerprint(process.env.DATABASE_URL);
  let manifest:Manifest={databaseFingerprint,users:{}};
  try {
    manifest=JSON.parse(await readFile(path,"utf8"));
    if(manifest.databaseFingerprint!==databaseFingerprint) throw safe("Local demo manifest belongs to another connection. No accounts changed.");
  } catch(error) { if((error as NodeJS.ErrnoException).code!=="ENOENT") throw error; }
  db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000})});
  const auth=createAuth(db,{autoSignIn:false});

  // Complete the collision and password checks for ALL addresses before ANY write.
  const existing=new Map();
  for(const demo of demos) {
    const user=await db.user.findFirst({where:{email:{equals:demo.email,mode:"insensitive"}}});
    if(user) {
      if(manifest.users[demo.email]!==user.id) {
        throw safe("Email collision: "+demo.email+" belongs to an unrecognized account. No accounts changed. Ask the owner before changing it.");
      }
      const account=await db.account.findFirst({where:{userId:user.id,providerId:"credential"}});
      if(!account?.password || !await verifyPassword({hash:account.password,password:demo.password})) {
        throw safe("The managed demo password has changed for "+demo.email+". No accounts changed; no password was reset.");
      }
      existing.set(demo.email,user);
    } else if(manifest.users[demo.email]) {
      throw safe("A managed demo account is missing. No accounts changed; inspect the local manifest first.");
    }
  }
  await mkdir(".auth-test",{recursive:true});
  if(!manifest.previousAccounts) {
    try {
      const previous=accountsPath.replace(".json",".before-simple-demo-"+Date.now()+".json");
      await copyFile(accountsPath,previous,constants.COPYFILE_EXCL);
      manifest.previousAccounts=previous;
    } catch(error) { if((error as NodeJS.ErrnoException).code!=="ENOENT") throw error; }
  }
  await writeFile(path,JSON.stringify(manifest,null,2)+"\n",{mode:0o600});
  const users:Record<string,unknown>={};
  for(const demo of demos) {
    let user=existing.get(demo.email);
    if(!user) {
      // Better Auth validates the shared 8..128 policy and hashes the password itself.
      const registered=await auth.api.signUpEmail({body:{name:demo.name,email:demo.email,password:demo.password}});
      user=await db.user.findUniqueOrThrow({where:{id:registered.user.id}});
      if(user.email!==demo.email || user.role!=="Tourist") throw safe("Unexpected signup result; no role was granted.");
      manifest.users[demo.email]=user.id;
      await writeFile(path,JSON.stringify(manifest,null,2)+"\n",{mode:0o600});
    }
    // Only the locally registered, positively identified demo IDs can receive these roles.
    if(user.name!==demo.name || user.role!==demo.role) {
      await db.user.update({where:{id:user.id},data:{name:demo.name,role:demo.role}});
    }
    users[demo.key]={name:demo.name,email:demo.email,password:demo.password,id:user.id};
    console.log("Ready: "+demo.email+" ("+demo.role+")");
  }
  let previousState:{existing?:unknown[];checks?:string[];createdAt?:string}={};
  try { previousState=JSON.parse(await readFile(accountsPath,"utf8")); }
  catch(error) { if((error as NodeJS.ErrnoException).code!=="ENOENT") throw error; }
  await writeFile(accountsPath,JSON.stringify({
    ...previousState,
    createdAt:previousState.createdAt??new Date().toISOString(),
    updatedAt:new Date().toISOString(),
    secretFingerprint:fingerprint(process.env.BETTER_AUTH_SECRET),
    users, checks:[], restartVerified:false,
    previousAccounts:manifest.previousAccounts,
    localDemo:true,
  },null,2)+"\n",{mode:0o600});
  console.log("Local demo preparation complete. Repeating this command preserves account IDs and password hashes.");
  console.log("Previous local credentials were archived; no other accounts or data were changed or deleted.");
} catch(error) {
  console.error((error as {safe?:boolean}).safe?(error as Error).message:"Local demo preparation failed. Sensitive details suppressed; no reset or deletion was performed.");
  process.exitCode=1;
} finally {if(db) await db.$disconnect();}
