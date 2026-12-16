import "dotenv/config";
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {readFile,writeFile,readdir,mkdir,open,unlink} from "node:fs/promises";
import {spawn} from "node:child_process";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {Client} from "pg";
import {PrismaClient} from "../generated/prisma/client";
import {PrismaPg} from "@prisma/adapter-pg";
import {hashPassword} from "better-auth/crypto";
type Item={id:string;slug:string};
type State={schema:string;pid:number;fingerprint:string;base:string;admin:{id:string;cookie:string};tourist:{id:string;cookie:string};peaks:Record<string,Item>;route:Item;created?:Item};
const marker=".auth-test/peak-location-test.json",mainUrl=process.env.DATABASE_URL!;
assert.ok(["127.0.0.1","localhost"].includes(new URL(mainUrl).hostname));
const sql=new Client({connectionString:mainUrl});await sql.connect();
let state:State={schema:"taula_peak_location_test_"+randomUUID().replaceAll("-",""),pid:0,fingerprint:"",base:"http://localhost:3007",admin:{id:"",cookie:""},tourist:{id:"",cookie:""},peaks:{},route:{id:"",slug:""}},db:PrismaClient|undefined;
function schema(){assert.match(state.schema,/^taula_peak_location_test_[a-f0-9]{32}$/);}
async function fingerprint(){const tables=(await sql.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows,all=[];for(const t of tables){assert.match(t.tablename,/^[A-Za-z_]+$/);all.push([t.tablename,(await sql.query(`SELECT * FROM public."${t.tablename}" ORDER BY 1`)).rows]);}return createHash("sha256").update(JSON.stringify(all)).digest("hex");}
async function req(path:string,cookie="",method="GET",body?:unknown){return fetch(state.base+path,{method,headers:{Origin:state.base,Cookie:cookie,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,redirect:"manual"});}
async function save(){await writeFile(marker,JSON.stringify(state));}
async function start(){schema();const url=new URL(mainUrl);url.searchParams.set("schema",state.schema);const log=await open(".auth-test/peak-location-server.log","a"),child=spawn(process.execPath,["--import",pathToFileURL(resolve("scripts/weather-fetch-mock.mjs")).href,"node_modules/next/dist/bin/next","start","--port","3007","--hostname","127.0.0.1"],{env:{...process.env,DATABASE_URL:url.toString(),BETTER_AUTH_URL:state.base},windowsHide:true,detached:true,stdio:["ignore",log.fd,log.fd]});state.pid=child.pid!;child.unref();await log.close();await save();for(let i=0;i<100;i++){try{if((await req("/api/catalog/routes")).ok)return;}catch{}await new Promise(r=>setTimeout(r,200));}throw new Error("Location test server did not start");}
async function stop(){let alive=true;try{process.kill(state.pid,0);}catch{alive=false;}if(alive){const r=await req(`/api/admin/catalog/peaks/${state.peaks.normal.id}`,state.admin.cookie);assert.ok(r.ok&&(await r.json()).id===state.peaks.normal.id,"server identity before stop");process.kill(state.pid);}state.pid=0;for(let i=0;i<80;i++){try{await req("/api/catalog/routes");}catch{return;}await new Promise(r=>setTimeout(r,100));}}
try{
 if(process.argv.includes("cleanup")){state=JSON.parse(await readFile(marker,"utf8"));schema();await stop();await sql.query(`DROP SCHEMA "${state.schema}" CASCADE`);assert.equal(await fingerprint(),state.fingerprint);await unlink(marker);console.log("Peak location test server/schema cleaned; main database unchanged");}
 else if(process.argv.includes("restart")){state=JSON.parse(await readFile(marker,"utf8"));const before=await(await req(`/api/admin/catalog/peaks/${state.peaks.normal.id}`,state.admin.cookie)).json();await stop();await start();const after=await(await req(`/api/admin/catalog/peaks/${state.peaks.normal.id}`,state.admin.cookie)).json();assert.equal(after.latitude,before.latitude);assert.equal(after.longitude,before.longitude);assert.equal(after.elevationM,before.elevationM);await save();console.log("Saved peak coordinates and elevation persist after server restart");}
 else{
  try{await readFile(marker);throw new Error("Clean up previous location fixture first");}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
  let occupied=false;try{await req("/");occupied=true;}catch{}assert.equal(occupied,false);await mkdir(".auth-test",{recursive:true});state.fingerprint=await fingerprint();schema();await sql.query(`CREATE SCHEMA "${state.schema}"`);await sql.query(`SET search_path TO "${state.schema}"`);for(const folder of(await readdir("prisma/migrations")).filter(n=>/^\d/.test(n)).sort())await sql.query(await readFile(`prisma/migrations/${folder}/migration.sql`,"utf8"));await sql.query("SET search_path TO public");
  const url=new URL(mainUrl);url.searchParams.set("schema",state.schema);db=new PrismaClient({adapter:new PrismaPg({connectionString:url.toString(),options:`-c search_path=${state.schema}`},{schema:state.schema})});
  const credentials:Record<string,{email:string;password:string}>={};for(const[name,role]of[["admin","Admin"],["tourist","Tourist"]]as const){const id=randomUUID(),email=`peak-location-${name}-${randomUUID()}@example.invalid`,password=randomUUID()+"Aa!8";await db.user.create({data:{id,name:"SYNTHETIC LOCATION "+name,email,role,accounts:{create:{id:randomUUID(),providerId:"credential",accountId:id,password:await hashPassword(password)}}}});state[name]={id,cookie:""};credentials[name]={email,password};}
  const common={nameKk:"SYNTHETIC LOCATION KK",nameRu:"SYNTHETIC LOCATION RU",nameEn:"SYNTHETIC LOCATION EN",descriptionKk:"ISOLATED TEST",descriptionRu:"ISOLATED TEST",descriptionEn:"ISOLATED TEST",districtKk:"TEST",districtRu:"TEST",districtEn:"TEST",photos:[{url:"/images/furmanov.jpg",origin:"OWN",source:"",attribution:"",license:"",licenseUrl:""}]};
  for(const[name,latitude,longitude,status]of[["normal",43.08,77.08,"PUBLISHED"],["empty",null,null,"PUBLISHED"],["zero",0,0,"PUBLISHED"],["draft",43.08,77.08,"DRAFT"]]as const)state.peaks[name]=await db.peak.create({data:{...common,slug:"synthetic-location-"+name,status,latitude,longitude,elevationM:3200},select:{id:true,slug:true}});
  state.route=await db.route.create({data:{...common,slug:"synthetic-location-route",status:"PUBLISHED",peakId:state.peaks.normal.id,startLatitude:43.2,startLongitude:77.2,finishLatitude:43.3,finishLongitude:77.3},select:{id:true,slug:true}});
  await start();for(const[name,body]of Object.entries(credentials)){const r=await req("/api/auth/sign-in/email","","POST",body);assert.ok(r.ok);state[name as "admin"|"tourist"].cookie=r.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");}await save();
  const path=`/api/admin/catalog/peaks/${state.peaks.normal.id}`,original=await db.peak.findUniqueOrThrow({where:{id:state.peaks.normal.id}});
  assert.equal((await req(path,"","PUT",original)).status,401);assert.equal((await req(path,state.tourist.cookie,"PUT",original)).status,403);
  for(const[latitude,longitude]of[[43,null],[null,77],[91,77],[43,181],["-",77]])assert.equal((await req(path,state.admin.cookie,"PUT",{...original,latitude,longitude})).status,422);
  const weatherPath=`/api/peaks/${state.peaks.normal.id}/weather`,before=await(await req(weatherPath)).json();assert.equal(before.source.latitude,43.08);
  assert.equal((await req(path,state.admin.cookie,"PUT",{...original,latitude:43.15,longitude:77.15})).status,200);const after=await(await req(weatherPath)).json();assert.equal(after.source.latitude,43.15);assert.equal(after.source.longitude,77.15);assert.equal(after.source.elevation,3200);
  assert.equal((await req(`/api/peaks/${state.peaks.draft.id}/weather`)).status,404);assert.match(await(await req(`/peaks/${state.peaks.draft.slug}`)).text(),/name="robots" content="noindex"/);
  assert.equal(await fingerprint(),state.fingerprint);console.log("Peak location API: role access, paired/ranged validation, saved coordinates, closed peak and fresh weather location passed; isolated server retained on 3007");
 }
}finally{await db?.$disconnect();await sql.end();}
