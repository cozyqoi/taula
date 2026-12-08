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
import { almatyToday,dateDay,rentalDays,peakReserved,emptySettings } from "../lib/rental-shared";

const marker=".auth-test/rentals-test.json",base="http://localhost:3002",mainUrl=process.env.DATABASE_URL!;
if(!["localhost","127.0.0.1"].includes(new URL(mainUrl).hostname))throw new Error("Rental checks require local PostgreSQL");
const sql=new Client({connectionString:mainUrl});await sql.connect();
type Fixture={schema:string;pid:number;fingerprint:string;users:Record<string,{id:string;cookie:string}>;orderId?:string;equipmentId?:string};
async function fingerprint(){const tables=(await sql.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows;const rows=[];for(const t of tables){if(!/^[A-Za-z_]+$/.test(t.tablename))throw new Error("Unexpected table");rows.push([t.tablename,(await sql.query(`SELECT * FROM public."${t.tablename}" ORDER BY 1`)).rows]);}return createHash("sha256").update(JSON.stringify(rows)).digest("hex");}
let fixture:Fixture={schema:"taula_rentals_test_"+randomUUID().replaceAll("-",""),pid:0,fingerprint:await fingerprint(),users:{}};
let db:PrismaClient|undefined;let checks=0;
function check(v:unknown,label:string){assert.ok(v,label);checks++;console.log("PASS "+label);}
async function request(url:string,user="",method="GET",body?:unknown,origin=base){return fetch(base+url,{method,headers:{Origin:origin,...(user?{Cookie:fixture.users[user].cookie}:{}),...(body===undefined?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body),redirect:"manual"});}
async function api(url:string,user="",method="GET",body?:unknown,status=200){const r=await request(url,user,method,body),v=await r.json();check(r.status===status,`${method} ${url.split("?")[0]} -> ${status} (${v.code??"ok"})`);return v;}
const day=(n:number)=>new Date((dateDay(almatyToday())+n)*86400000).toISOString().slice(0,10);
function safeSchema(){if(!/^taula_rentals_test_[a-f0-9]{32}$/.test(fixture.schema))throw new Error("Unsafe test schema");}
async function start(){safeSchema();const url=new URL(mainUrl);url.searchParams.set("schema",fixture.schema);const log=await open(".auth-test/rentals-server.log","a");const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--port","3002","--hostname","127.0.0.1"],{env:{...process.env,DATABASE_URL:url.toString(),BETTER_AUTH_URL:base,PORT:"3002"},windowsHide:true,detached:true,stdio:["ignore",log.fd,log.fd]});fixture.pid=child.pid!;child.unref();await log.close();await writeFile(marker,JSON.stringify(fixture));let ready=false;for(let n=0;n<100;n++){try{if((await request("/api/equipment")).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}check(ready,"isolated rental server ready");}
async function stop(){if(!fixture.pid)return;const r=await request("/api/rentals","admin");if(!r.ok)throw new Error("Cannot verify isolated server");const orders=await r.json();if(fixture.orderId&&!orders.some((o:{id:string})=>o.id===fixture.orderId))throw new Error("Server is not the fixture");process.kill(fixture.pid);fixture.pid=0;for(let n=0;n<80;n++){try{await request("/api/equipment");}catch{return;}await new Promise(r=>setTimeout(r,100));}}
async function cleanup(){safeSchema();if(fixture.pid)await stop();const assets=(await sql.query(`SELECT "storageKey" FROM "${fixture.schema}"."UploadAsset"`)).rows;await sql.query(`DROP SCHEMA "${fixture.schema}" CASCADE`);for(const a of assets){if(!/^[a-f0-9-]{36}\.webp$/.test(a.storageKey))throw new Error("Unexpected asset");await unlink(path.resolve("storage/uploads",a.storageKey)).catch(()=>{});}check(await fingerprint()===fixture.fingerprint,"all main-schema data unchanged");await unlink(marker).catch(()=>{});}
try{
 if(process.argv.includes("cleanup")){fixture=JSON.parse(await readFile(marker,"utf8"));await cleanup();}
 else if(process.argv.includes("restart")){fixture=JSON.parse(await readFile(marker,"utf8"));await stop();await start();const o=await api(`/api/rentals/${fixture.orderId}`,"tourist");check(o.id===fixture.orderId&&o.items.length>0,"order and authenticated session persist after restart");}
 else{
  check(rentalDays("2028-02-29","2028-02-29")===1&&rentalDays("2028-02-28","2028-03-01")===3,"inclusive same-day and leap-day calculation");
  check(Number.isNaN(dateDay("2027-02-29")),"invalid calendar date rejected");
  check(almatyToday(new Date("2026-12-08T20:00:00Z"))==="2026-12-09","Asia/Almaty date boundary");
  check(peakReserved([{startsOn:day(1),returnsOn:day(2),quantity:1,status:"CONFIRMED"},{startsOn:day(4),returnsOn:day(5),quantity:1,status:"CONFIRMED"}],day(1),day(5))===1,"availability uses maximum simultaneous quantity, not sum");
  try{await readFile(marker);throw new Error("Clean up existing rental fixture first");}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
  try{await fetch(base);throw new Error("Port 3002 is occupied");}catch(e){if((e as Error).message==="Port 3002 is occupied")throw e;}
  await mkdir(".auth-test",{recursive:true});safeSchema();await sql.query(`CREATE SCHEMA "${fixture.schema}"`);await sql.query(`SET search_path TO "${fixture.schema}"`);
  for(const folder of (await readdir("prisma/migrations")).filter(v=>/^\d/.test(v)).sort())await sql.query(await readFile(`prisma/migrations/${folder}/migration.sql`,"utf8"));await sql.query("SET search_path TO public");
  const url=new URL(mainUrl);url.searchParams.set("schema",fixture.schema);db=new PrismaClient({adapter:new PrismaPg({connectionString:url.toString(),options:`-c search_path=${fixture.schema}`},{schema:fixture.schema})});
  const credentials:Record<string,{email:string;password:string}>={};
  for(const [name,role] of [["admin","Admin"],["admin2","Admin"],["tourist","Tourist"],["other","Tourist"],["guide","Guide"]] as const){const id=randomUUID(),email=`rental-${name}-${randomUUID()}@example.invalid`,password=randomUUID()+"Aa!9";await db.user.create({data:{id,name:"ISOLATED RENTAL TEST "+name,email,role,accounts:{create:{id:randomUUID(),accountId:id,providerId:"credential",password:await hashPassword(password)}}}});fixture.users[name]={id,cookie:""};credentials[name]={email,password};}
  await start();for(const [i,[name,body]] of Object.entries(credentials).entries()){if(i)await new Promise(r=>setTimeout(r,11000));const r=await request("/api/auth/sign-in/email","","POST",body);check(r.ok,"login "+name);fixture.users[name].cookie=r.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");}await writeFile(marker,JSON.stringify(fixture));
  const item={nameKk:"ISOLATED жабдық",nameRu:"ISOLATED снаряжение",nameEn:"ISOLATED equipment",descriptionKk:"TEST",descriptionRu:"TEST",descriptionEn:"TEST",category:"TENTS",variant:"TEST",photos:[],dailyPriceKzt:1000,quantity:1,status:"DRAFT"};
  for(const [who,status] of [["",401],["tourist",403],["guide",403]] as const){await api("/api/admin/equipment",who,"POST",item,status);await api("/api/admin/rental-settings",who,"PUT",{},status);}
  let e=await api("/api/admin/equipment","admin","POST",item);const epath=`/api/admin/equipment/${e.id}`;fixture.equipmentId=e.id;
  check(!(await(await request(`/equipment/${e.id}`)).text()).includes(item.nameEn),"draft hidden at direct public link");check((await api("/api/equipment")).length===0,"draft hidden from catalogue API");
  await api(epath,"admin","PUT",{...item,status:"PUBLISHED"},422);
  const form=new FormData();form.set("kind","PHOTO");form.set("file",new File([await readFile("public/images/furmanov.jpg")],"test.jpg",{type:"image/jpeg"}));const upload=await fetch(base+"/api/admin/uploads",{method:"POST",headers:{Origin:base,Cookie:fixture.users.admin.cookie},body:form});check(upload.status===201,"existing safe photo upload reused");const asset=await upload.json();const photo={assetId:asset.id,url:asset.url,origin:"OWN",source:"",attribution:"",license:"",licenseUrl:""};
  const published={...item,status:"PUBLISHED",photos:[photo]};e=await api(epath,"admin","PUT",published);check((await request(asset.url)).ok,"published equipment photo public");
  for(const q of ["q=жабдық","q=СНАРЯЖЕНИЕ","q=equipment&category=TENTS&min=1000&max=1000"])check((await api("/api/equipment?"+encodeURI(q))).length===1,"search and price/category match");check((await api("/api/equipment?max=999")).length===0,"price filter excludes mismatch");
  const raw={items:[{equipmentId:e.id,quantity:1}],startsOn:day(2),returnsOn:day(2),method:"PICKUP"};await api("/api/rentals/quote","","POST",raw,409);
  const settings={...emptySettings};for(const l of ["Kk","Ru","En"] as const){settings[`pickupAddress${l}`]="ISOLATED PICKUP";settings[`pickupInstruction${l}`]="TEST INSTRUCTIONS";settings[`deliveryZone${l}`]="TEST ZONE";}settings.deliveryEnabled=true;settings.deliveryFeeKzt=700;await api("/api/admin/rental-settings","admin","PUT",settings);
  const one=await api("/api/rentals/quote","","POST",raw);check(one.days===1&&one.totalKzt===1000,"one-day pickup quote");const long=await api("/api/rentals/quote","","POST",{...raw,returnsOn:day(4),method:"DELIVERY"});check(long.days===3&&long.totalKzt===3700,"multi-day delivery quote");
  for(const patch of [{startsOn:day(-1)},{returnsOn:day(1)},{startsOn:"2027-02-29"},{items:[{equipmentId:e.id,quantity:-1}]}])await api("/api/rentals/quote","","POST",{...raw,...patch},422);
  const checkout={...raw,recipientName:"PRIVATE RECIPIENT",phone:"+12025550123",address:"PRIVATE ADDRESS",comment:"PRIVATE COMMENT",desiredTime:"TEST TIME",method:"DELIVERY",expectedTotalKzt:1700,requestKey:randomUUID(),touristId:fixture.users.other.id,totalKzt:1};
  await api("/api/rentals","","POST",checkout,401);await api("/api/rentals","guide","POST",checkout,403);await api("/api/rentals","admin","POST",checkout,403);
  await api("/api/rentals","tourist","POST",{...checkout,expectedTotalKzt:1},409);
  const dup=await Promise.all([api("/api/rentals","tourist","POST",checkout),api("/api/rentals","tourist","POST",checkout)]);check(dup[0].id===dup[1].id,"double submit creates one order");const order=dup[0];fixture.orderId=order.id;await writeFile(marker,JSON.stringify(fixture));
  check(order.totalKzt===1700&&order.items[0].dailyPriceKzt===1000&&order.paymentStatus==="UNPAID","server ignores browser totals and keeps payment separate");check((await api("/api/rentals","other")).length===0,"browser touristId ignored");
  for(const who of ["other","guide",""]){await api(`/api/rentals/${order.id}`,who,"GET",undefined,who==="other"?404:who?403:401);}
  await api(`/api/rentals/${order.id}`,"other","PATCH",{status:"CANCELLED_TOURIST"},404);check((await request("/api/rentals","tourist","POST",checkout,"https://untrusted.example")).status===403,"cross-origin checkout blocked");
  const publicText=JSON.stringify(await api("/api/equipment"))+(await(await request("/equipment")).text())+(await(await request("/account/rentals","other")).text());check(![checkout.address,checkout.phone,checkout.comment].some(s=>publicText.includes(s)),"private delivery fields absent from public and other-owner pages");
  async function make(patch:Record<string,unknown>={},user="tourist"){const body={...checkout,...patch,requestKey:randomUUID()};const q=await api("/api/rentals/quote",user,"POST",body);return api("/api/rentals",user,"POST",{...body,expectedTotalKzt:q.totalKzt});}
  const second=await make({},"other");const races=await Promise.all([request(`/api/rentals/${order.id}`,"admin","PATCH",{status:"CONFIRMED"}),request(`/api/rentals/${second.id}`,"admin2","PATCH",{status:"CONFIRMED"})]);check(races.filter(r=>r.status===200).length===1&&races.filter(r=>r.status===409).length===1,"parallel confirmations by different admins protect last item");
  check(await db.rental.count({where:{status:"CONFIRMED"}})===1,"exactly one reservation committed");const winner=races[0].status===200?order:second,loser=races[0].status===200?second:order;
  await api(epath,"admin","PUT",{...published,quantity:0},409);await api(epath,"admin","DELETE",{},409);
  await api(`/api/rentals/${winner.id}`,"admin","PATCH",{status:"ISSUED"},409);
  await api(`/api/rentals/${winner.id}`,winner.id===order.id?"tourist":"other","PATCH",{status:"CANCELLED_TOURIST"});await api(`/api/rentals/${winner.id}`,"admin","PATCH",{status:"ISSUED"},409);await api(`/api/rentals/${loser.id}`,"admin","PATCH",{status:"CONFIRMED"});await api(`/api/rentals/${loser.id}`,"admin","PATCH",{status:"CANCELLED_ADMIN"});
  // Disjoint reservations fit a long requested period when simultaneous peak fits.
  const smallA=await make({startsOn:day(10),returnsOn:day(11)}),smallB=await make({startsOn:day(13),returnsOn:day(14)});for(const o of [smallA,smallB])await api(`/api/rentals/${o.id}`,"admin","PATCH",{status:"CONFIRMED"});
  await api(epath,"admin","PUT",{...published,quantity:2});const spanning=await make({startsOn:day(10),returnsOn:day(14)});await api(`/api/rentals/${spanning.id}`,"admin","PATCH",{status:"CONFIRMED"});
  await api(epath,"admin","PUT",{...published,quantity:1},409);
  // Atomic multi-item confirmation rolls back all reservations on any shortage.
  const spare=await api("/api/admin/equipment","admin","POST",{...published,nameEn:"ISOLATED spare",quantity:1});
  await api(epath,"admin","PUT",{...published,quantity:3});
  const multi=await make({items:[{equipmentId:spare.id,quantity:1},{equipmentId:e.id,quantity:1}],startsOn:day(10),returnsOn:day(14)});
  await api(epath,"admin","PUT",{...published,quantity:2});
  await api(`/api/rentals/${multi.id}`,"admin","PATCH",{status:"CONFIRMED"},409);check((await api(`/api/rentals/${multi.id}`,"tourist")).status==="PENDING","failed multi-item confirmation leaves entire order pending");
  const spareOnly=await make({items:[{equipmentId:spare.id,quantity:1}],startsOn:day(10),returnsOn:day(14)});await api(`/api/rentals/${spareOnly.id}`,"admin","PATCH",{status:"CONFIRMED"});
  // Snapshots survive changed prices, fulfillment settings and archival.
  await api(epath,"admin","PUT",{...published,dailyPriceKzt:2500,quantity:2,status:"ARCHIVED"});await api("/api/admin/rental-settings","admin","PUT",{...settings,deliveryFeeKzt:9000,pickupAddressRu:"CHANGED"});const unchanged=await api(`/api/rentals/${order.id}`,"tourist");check(unchanged.totalKzt===1700&&unchanged.deliveryFeeKzt===700&&unchanged.items[0].nameRu===item.nameRu&&unchanged.fulfillment.pickupAddressRu==="ISOLATED PICKUP","order keeps original item and fulfillment snapshots");
  await api("/api/rentals/quote","","POST",raw,409);check((await api("/api/rentals","tourist")).some((o:{id:string})=>o.id===smallA.id),"archiving retains existing orders");await api(epath,"admin","PUT",{...published,quantity:2});
  const todayOrder=await make({startsOn:day(0),returnsOn:day(0),items:[{equipmentId:e.id,quantity:1}]});await api(`/api/rentals/${todayOrder.id}`,"admin","PATCH",{status:"CONFIRMED"});await api(`/api/rentals/${todayOrder.id}`,"tourist","PATCH",{status:"CANCELLED_TOURIST"},409);await api(`/api/rentals/${todayOrder.id}`,"admin","PATCH",{status:"ISSUED"});await api(`/api/rentals/${todayOrder.id}`,"tourist","PATCH",{status:"CANCELLED_TOURIST"},409);
  await db.rental.update({where:{id:todayOrder.id},data:{startsOn:new Date(day(-2)),returnsOn:new Date(day(-1))}});const late=await api("/api/rentals/quote","","POST",{...raw,startsOn:day(30),returnsOn:day(30)});check(late.items[0].available===1,"overdue unreturned equipment blocks future availability indefinitely");await api(epath,"admin","PUT",{...published,quantity:0},409);await api(`/api/rentals/${todayOrder.id}`,"admin","PATCH",{status:"RETURNED"});check((await api("/api/rentals/quote","","POST",{...raw,startsOn:day(30),returnsOn:day(30)})).items[0].available===2,"return releases overdue inventory");
  const rejected=await make();await api(`/api/rentals/${rejected.id}`,"admin","PATCH",{status:"REJECTED"});await api(`/api/rentals/${rejected.id}`,"admin","PATCH",{status:"ISSUED"},409);
  const noHistory=await api("/api/admin/equipment","admin","POST",item);await api(`/api/admin/equipment/${noHistory.id}`,"admin","DELETE",{});
  const events=await db.rentalEvent.findMany({where:{rentalId:todayOrder.id},orderBy:{createdAt:"asc"}});check(events.map(e=>e.status).join(",")==="PENDING,CONFIRMED,ISSUED,RETURNED","status history records valid transitions");
  await stop();await start();const persisted=await api(`/api/rentals/${order.id}`,"tourist");check(persisted.totalKzt===1700&&persisted.phone===checkout.phone,"order, private details and session persist after restart");
  check(!(await readFile(".auth-test/rentals-server.log","utf8")).includes(checkout.phone)&&!(await readFile(".auth-test/rentals-server.log","utf8")).includes(checkout.address),"phone and address absent from server log");
  check(await fingerprint()===fixture.fingerprint,"main database unchanged after full integration suite");console.log(`Rental suite: ${checks} checks passed`);
  if(!process.argv.includes("--keep"))await cleanup();
 }
}finally{await db?.$disconnect();await sql.end();}
