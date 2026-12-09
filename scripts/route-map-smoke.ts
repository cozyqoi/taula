import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID,createHash } from "node:crypto";
import { readFile,writeFile,mkdir,readdir,unlink,open } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { Client } from "pg";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";

const marker=".auth-test/route-map-test.json",base="http://localhost:3003",mainUrl=process.env.DATABASE_URL!;
if(!["localhost","127.0.0.1"].includes(new URL(mainUrl).hostname))throw new Error("Map checks require local PostgreSQL");
const sql=new Client({connectionString:mainUrl});await sql.connect();
type State={schema:string;pid:number;fingerprint:string;users:Record<string,{id:string;cookie:string}>;routes:Record<string,{id:string;slug:string;assetId:string|null}>};
let state:State={schema:"taula_map_test_"+randomUUID().replaceAll("-",""),pid:0,fingerprint:"",users:{},routes:{}};
let db:PrismaClient|undefined,checks=0;
async function fingerprint(){const tables=(await sql.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows,rows=[];for(const t of tables){assert.match(t.tablename,/^[A-Za-z_]+$/);rows.push([t.tablename,(await sql.query(`SELECT * FROM public."${t.tablename}" ORDER BY 1`)).rows]);}return createHash("sha256").update(JSON.stringify(rows)).digest("hex");}
function check(v:unknown,label:string){assert.ok(v,label);checks++;console.log("PASS "+label);}
async function req(url:string,who="",method="GET",body?:unknown){return fetch(base+url,{method,headers:{Origin:base,...(who?{Cookie:state.users[who].cookie}:{}),...(body===undefined?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body),redirect:"manual"});}
async function api(url:string,who="",method="GET",body?:unknown,status=200){const r=await req(url,who,method,body),v=await r.json();check(r.status===status,`${method} ${url.split("?")[0]} -> ${status} (${v.code??"ok"})`);return v;}
function safeSchema(){assert.match(state.schema,/^taula_map_test_[a-f0-9]{32}$/);}
async function start(){safeSchema();const url=new URL(mainUrl);url.searchParams.set("schema",state.schema);const log=await open(".auth-test/route-map-server.log","a");const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--port","3003","--hostname","127.0.0.1"],{env:{...process.env,DATABASE_URL:url.toString(),BETTER_AUTH_URL:base,PORT:"3003"},windowsHide:true,detached:true,stdio:["ignore",log.fd,log.fd]});state.pid=child.pid!;child.unref();await log.close();await writeFile(marker,JSON.stringify(state));let ready=false;for(let i=0;i<100;i++){try{if((await req("/api/catalog/routes")).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}check(ready,"isolated map server ready");}
async function stop(){if(!state.pid)return;const route=state.routes.normal;if(route){const r=await req(`/api/admin/catalog/routes/${route.id}`,"admin");check(r.ok&&(await r.json()).id===route.id,"target is the isolated map server");}process.kill(state.pid);state.pid=0;for(let i=0;i<80;i++){try{await req("/api/catalog/routes");}catch{return;}await new Promise(r=>setTimeout(r,100));}}
async function cleanup(){safeSchema();await stop();const assets=(await sql.query(`SELECT "storageKey" FROM "${state.schema}"."UploadAsset"`)).rows;await sql.query(`DROP SCHEMA "${state.schema}" CASCADE`);for(const a of assets){assert.match(a.storageKey,/^[a-f0-9-]{36}\.(webp|gpx)$/);await unlink(path.resolve("storage/uploads",a.storageKey)).catch(()=>{});}check(await fingerprint()===state.fingerprint,"main data unchanged after map tests and cleanup");await unlink(marker).catch(()=>{});}
const doc=(body:string)=>Buffer.from(`<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1" creator="TAULA SYNTHETIC TEST ONLY">${body}</gpx>`);
const trk=(points:string)=>`<trk><trkseg>${points}</trkseg></trk>`,pt=(lat:number,lon:number)=>`<trkpt lat="${lat}" lon="${lon}"/>`;
try{
 if(process.argv.includes("cleanup")){state=JSON.parse(await readFile(marker,"utf8"));await cleanup();}
 else if(process.argv.includes("restart")){state=JSON.parse(await readFile(marker,"utf8"));const before=await api(`/api/admin/catalog/routes/${state.routes.normal.id}`,"admin");await stop();await start();const v=await api(`/api/routes/${state.routes.normal.id}/geometry`);check(v.geometry.segments.length===1,"geometry persists after restart");const after=await api(`/api/admin/catalog/routes/${state.routes.normal.id}`,"admin");for(const key of ["distanceKm","elevationGainM","elevationLossM","elevationMinM","elevationMaxM","gpxTrackId","metricSources"]){assert.deepEqual(after[key],before[key]);}check(true,"applied measurements, primary track and provenance persist after restart");}
 else{
  try{await readFile(marker);throw new Error("Clean up the previous map fixture first");}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
  try{await fetch(base);throw new Error("Port 3003 is occupied");}catch(e){if((e as Error).message==="Port 3003 is occupied")throw e;}
  state.fingerprint=await fingerprint();await mkdir(".auth-test",{recursive:true});safeSchema();await sql.query(`CREATE SCHEMA "${state.schema}"`);await sql.query(`SET search_path TO "${state.schema}"`);
  for(const folder of (await readdir("prisma/migrations")).filter(v=>/^\d/.test(v)).sort())await sql.query(await readFile(`prisma/migrations/${folder}/migration.sql`,"utf8"));await sql.query("SET search_path TO public");
  const url=new URL(mainUrl);url.searchParams.set("schema",state.schema);db=new PrismaClient({adapter:new PrismaPg({connectionString:url.toString(),options:`-c search_path=${state.schema}`},{schema:state.schema})});
  const credentials:Record<string,{email:string;password:string}>={};
  for(const [name,role] of [["admin","Admin"],["guide","Guide"],["tourist","Tourist"]] as const){const id=randomUUID(),email=`map-${name}-${randomUUID()}@example.invalid`,password=randomUUID()+"Aa!8";await db.user.create({data:{id,name:"SYNTHETIC MAP TEST "+name,email,role,accounts:{create:{id:randomUUID(),accountId:id,providerId:"credential",password:await hashPassword(password)}}}});state.users[name]={id,cookie:""};credentials[name]={email,password};}
  await start();for(const [i,[name,body]] of Object.entries(credentials).entries()){if(i)await new Promise(r=>setTimeout(r,11000));const r=await req("/api/auth/sign-in/email","","POST",body);check(r.ok,"login "+name);state.users[name].cookie=r.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");}await writeFile(marker,JSON.stringify(state));
  async function upload(bytes:Buffer,kind:"PHOTO"|"GPX",status=201){const form=new FormData();form.set("kind",kind);form.set("file",new File([new Uint8Array(bytes)],kind==="GPX"?"synthetic-test.gpx":"test-photo.jpg",{type:kind==="GPX"?"application/gpx+xml":"image/jpeg"}));const r=await fetch(base+"/api/admin/uploads",{method:"POST",headers:{Origin:base,Cookie:state.users.admin.cookie},body:form});const v=await r.json();check(r.status===status,`${kind} upload -> ${status}`);return v;}
  const photo=await upload(await readFile("public/images/furmanov.jpg"),"PHOTO");
  const body={nameKk:"SYNTHETIC MAP TEST",nameRu:"SYNTHETIC MAP TEST",nameEn:"SYNTHETIC MAP TEST",descriptionKk:"Synthetic fixture only",descriptionRu:"Synthetic fixture only",descriptionEn:"Synthetic fixture only",districtKk:"TEST",districtRu:"TEST",districtEn:"TEST",status:"PUBLISHED",photos:[{assetId:photo.id,url:photo.url,origin:"OWN",source:"",attribution:"",license:"",licenseUrl:""}],distanceKm:1.25,elevationGainM:99,durationHours:2.5};
  async function create(name:string,bytes:Buffer|null,extra:Record<string,unknown>={}){const asset=bytes?await upload(bytes,"GPX"):null;const route=await api("/api/admin/catalog/routes","admin","POST",{...body,slug:"synthetic-map-test-"+name,gpxAssetId:asset?.id??null,...extra},201);state.routes[name]={id:route.id,slug:route.slug,assetId:asset?.id??null};return route;}
  const normalBytes=doc(trk(pt(43.1,77.1)+pt(43.102,77.103)+pt(43.104,77.106)));
  await create("normal",normalBytes);await create("rte",doc('<rte><rtept lat="43.2" lon="77.2"/><rtept lat="43.21" lon="77.21"/></rte>'));
  await create("segments",doc(`<trk><trkseg>${pt(43,77)}${pt(43.001,77.001)}</trkseg><trkseg>${pt(43.02,77.02)}${pt(43.021,77.021)}</trkseg></trk>`));
  await create("loop",doc(trk(pt(43.1,77.1)+pt(43.102,77.103)+pt(43.1,77.1))));
  await create("waypoints",doc('<wpt lat="43.1" lon="77.1"><name>&lt;script&gt;alert(1)&lt;/script&gt;</name></wpt><wpt lat="43.105" lon="77.105"/>'));
  await create("empty",null);await create("coordinates",null,{startLatitude:43.1,startLongitude:77.1,finishLatitude:43.105,finishLongitude:77.105});
  await create("draft",normalBytes,{status:"DRAFT"});await create("archived",normalBytes,{status:"ARCHIVED"});
  await create("corrupt",normalBytes);const corruptAsset=await db.uploadAsset.findUniqueOrThrow({where:{id:state.routes.corrupt.assetId!}});await writeFile(path.resolve("storage/uploads",corruptAsset.storageKey),'<gpx version="1.1"><trk>');
  await create("missing",normalBytes);const missingAsset=await db.uploadAsset.findUniqueOrThrow({where:{id:state.routes.missing.assetId!}});await unlink(path.resolve("storage/uploads",missingAsset.storageKey));
  const largeBytes=doc(trk(Array.from({length:100000},(_,i)=>pt(43.1+i/10000000,77.1+i/10000000)).join('')));await create("large",largeBytes);
  const mutable=await create("mutable",normalBytes);
  for(const [name,expected] of [["normal",1],["rte",1],["segments",2]] as const){const v=await api(`/api/routes/${state.routes[name].id}/geometry`);check(v.geometry.segments.length===expected,"track/route segments preserved: "+name);}
  check((await api(`/api/routes/${state.routes.loop.id}/geometry`)).geometry.closed,"closed GPX shares endpoints");
  const waypoints=await api(`/api/routes/${state.routes.waypoints.id}/geometry`);check(waypoints.geometry.segments.length===0&&waypoints.geometry.waypoints.length===2&&!JSON.stringify(waypoints).includes("script"),"waypoints have no invented line or GPX text HTML");
  const empty=await api(`/api/routes/${state.routes.empty.id}/geometry`);check(!empty.geometry&&!empty.coordinates.length,"no GPX means no geometry");
  const coordinates=await api(`/api/routes/${state.routes.coordinates.id}/geometry`);check(!coordinates.geometry&&coordinates.coordinates.length===2,"manual points returned separately without geometry");
  for(const name of ["draft","archived"]){for(const who of ["","guide","tourist"]){const r=await req(`/api/routes/${state.routes[name].id}/geometry`,who);check(r.status===404&&r.headers.get("cache-control")?.includes("no-store"),"closed geometry denied to "+(who||"guest"));check((await req(`/api/files/${state.routes[name].assetId}`,who)).status===404,"closed source denied to "+(who||"guest"));}await api(`/api/routes/${state.routes[name].id}/geometry`,"admin");}
  for(const name of ["corrupt","missing"])await api(`/api/routes/${state.routes[name].id}/geometry`,"","GET",undefined,422);
  const response=await req(`/api/routes/${state.routes.normal.id}/geometry`);check(response.headers.get("cache-control")==="private, no-store","geometry is not globally cached");
  const raw=await req(`/api/files/${state.routes.normal.assetId}`);check(raw.ok&&raw.headers.get("content-disposition")?.startsWith("attachment"),"original download still works");check(Buffer.compare(Buffer.from(await raw.arrayBuffer()),normalBytes)===0,"source GPX bytes unchanged");
  const big=await api(`/api/routes/${state.routes.large.id}/geometry`);check(big.geometry.simplified&&big.geometry.pointCount===100000&&big.geometry.displayPointCount<=12000,"large GPX display is bounded and simplified");
  const largeRaw=Buffer.from(await(await req(`/api/files/${state.routes.large.assetId}`)).arrayBuffer());check(createHash("sha256").update(largeRaw).digest("hex")===createHash("sha256").update(largeBytes).digest("hex"),"large original preserved without sampling");
  await upload(Buffer.from('<!DOCTYPE gpx [<!ENTITY x SYSTEM "file:///etc/passwd">]><gpx version="1.1">&x;</gpx>'),"GPX",422);await upload(doc('<wpt lat="91" lon="77"/>'),"GPX",422);
  const replacement=await upload(doc('<rte><rtept lat="44" lon="78"/><rtept lat="44.1" lon="78.1"/></rte>'),"GPX"),mutablePath=`/api/admin/catalog/routes/${mutable.id}`;
  await api(mutablePath,"admin","PUT",{...body,slug:mutable.slug,gpxAssetId:replacement.id},422);
  await api(mutablePath,"admin","PUT",{...body,slug:mutable.slug,gpxAssetId:replacement.id,confirmGpx:mutable.gpxAssetId});
  const replaced=await api(`/api/routes/${mutable.id}/geometry`);check(replaced.assetId===replacement.id&&replaced.geometry.start[0]===44,"replacement seen by a fresh geometry request");check((await req(`/api/files/${mutable.gpxAssetId}`)).status===404,"replaced file no longer public");
  await api(mutablePath,"admin","PUT",{...body,slug:mutable.slug,gpxAssetId:null,confirmGpx:replacement.id});check(!(await api(`/api/routes/${mutable.id}/geometry`)).geometry,"detach removes map geometry");check((await req(`/api/files/${replacement.id}`)).status===404,"detached source no longer public");
  await api(mutablePath,"admin","PUT",{...body,slug:mutable.slug,gpxAssetId:replacement.id,status:"DRAFT"});await api(`/api/routes/${mutable.id}/geometry`,"","GET",undefined,404);await api(`/api/routes/${mutable.id}/geometry`,"admin");
  const unchanged=await db.route.findUniqueOrThrow({where:{id:mutable.id}});check(unchanged.distanceKm===1.25&&unchanged.elevationGainM===99&&unchanged.durationHours===2.5,"GPX never overwrites manual measurements");
  const hike:Record<string,unknown>={routeId:state.routes.normal.id,startsAt:new Date(Date.now()+10*86400000).toISOString(),priceKzt:1000,capacity:5,status:"PUBLISHED"};for(const f of ["name","description","meeting","included","bring"])for(const l of ["Kk","Ru","En"])hike[f+l]="SYNTHETIC MAP TEST HIKE";await api("/api/hikes","guide","POST",hike);
  await writeFile(marker,JSON.stringify(state));check(await fingerprint()===state.fingerprint,"all main data unchanged by map integration tests");console.log(`Map integration: ${checks} checks passed. Isolated server retained on localhost:3003; run test:map -- cleanup afterwards.`);
 }
}finally{await db?.$disconnect();await sql.end();}
