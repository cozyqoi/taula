import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID,createHash } from "node:crypto";
import { readFile,writeFile,mkdir,unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { MAX_FILE_BYTES } from "../lib/upload-limits";
const db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL})});
const base=process.env.BETTER_AUTH_URL??"http://localhost:3000",marker=".auth-test/upload-restart.json";
const prefix="uploads-test-"+randomUUID(),users:string[]=[],peaks:string[]=[],routes:string[]=[],assets:string[]=[];
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const bytesHash=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
let checks=0,keep=false;
function check(v:unknown,label:string){assert.ok(v,label);checks++;console.log("PASS "+label);}
async function request(url:string,cookie="",method="GET",body?:unknown){return fetch(base+url,{method,redirect:"manual",headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},body:body===undefined?undefined:JSON.stringify(body)});}
async function result(r:Response,status:number,label:string){const b=await r.json();check(r.status===status,label+" ("+r.status+")");return b;}
async function upload(cookie:string,bytes:Uint8Array,kind:string,name:string,status=201){const body=new FormData();body.set("kind",kind);body.set("file",new File([new Uint8Array(bytes)],name,{type:"application/octet-stream"}));const r=await fetch(base+"/api/admin/uploads",{method:"POST",headers:{Cookie:cookie,Origin:base},body});const asset=await result(r,status,"upload "+name);if(r.ok)assets.push(asset.id);return asset;}
async function cleanup(routeIds:string[],peakIds:string[],assetIds:string[],userIds:string[]){
  await db.route.deleteMany({where:{id:{in:routeIds}}});await db.peak.deleteMany({where:{id:{in:peakIds}}});
  const owned=await db.uploadAsset.findMany({where:{id:{in:assetIds},uploadedById:{in:userIds}}});
  await db.uploadAsset.deleteMany({where:{id:{in:owned.map(x=>x.id)}}});
  for(const asset of owned){assert.match(asset.storageKey,/^[a-f0-9-]{36}\.(webp|gpx)$/);await unlink(path.join(process.cwd(),"storage/uploads",asset.storageKey));}
  await db.user.deleteMany({where:{id:{in:userIds}}});
}
const fixture={slug:prefix,nameKk:"Ә Ғ Қ Ң Ө Ұ Ү Һ І",nameRu:"Тест загрузки",nameEn:prefix,descriptionKk:"Қазақша сипаттама ".repeat(100),descriptionRu:"Тестовая запись",descriptionEn:"Test fixture",districtKk:"Алматы",districtRu:"Алматы",districtEn:"Almaty",status:"PUBLISHED",photos:[{url:"/images/furmanov.jpg",origin:"OWN",source:"",attribution:"",license:"",licenseUrl:""}],informationSource:""};
const gpx=Buffer.from('<?xml version="1.0" encoding="UTF-8"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="TAULA test"><trk><trkseg><trkpt lat="43.1" lon="77.1"/><trkpt lat="43.2" lon="77.2"/></trkseg></trk></gpx>');
try{
  if(process.argv.includes("after-restart")){
    const state=JSON.parse(await readFile(marker,"utf8"));
    for(const file of state.files){const r=await request("/api/files/"+file.id);check(r.ok&&bytesHash(new Uint8Array(await r.arrayBuffer()))===file.hash,"uploaded bytes persist after restart and build");}
    const route=await db.route.findUniqueOrThrow({where:{id:state.routes[0]}});
    check(route.gpxAssetId===state.gpxId&&route.informationSource===null&&route.durationHours===2.5&&route.routeType==="LOOP","attachment, null source and manual measurements persist");
    check(await db.peakCollection.count({where:{peakId:state.peaks[0],collectionId:"alatau-15"}})===1,"collection membership persists");
    await cleanup(state.routes,state.peaks,state.assets,state.users);await unlink(marker);
  }else{
    try{await readFile(marker);throw new Error("Finish the pending after-restart check first");}catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;}
    const baseline=hash([await db.user.findMany({orderBy:{id:"asc"}}),await db.account.findMany({orderBy:{id:"asc"}}),await db.peak.findMany({orderBy:{id:"asc"}}),await db.route.findMany({orderBy:{id:"asc"}})]);
    const cookies:Record<string,string>={};
    for(const role of ["Admin","Tourist","Guide"] as const){
      await new Promise(r=>setTimeout(r,11000));
      const r=await request("/api/auth/sign-up/email","","POST",{name:prefix,email:prefix+role+"@example.com",password:randomUUID()+"Aa!8"});
      const body=await result(r,200,"temporary "+role+" registration");users.push(body.user.id);
      if(role!=="Tourist")await db.user.update({where:{id:body.user.id},data:{role}});
      cookies[role]=r.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
    }
    const admin=cookies.Admin,original=await readFile("public/images/furmanov.jpg");
    for(const cookie of ["",cookies.Tourist,cookies.Guide]){
      await upload(cookie,original,"PHOTO","photo.jpg",cookie?403:401);
      await upload(cookie,gpx,"GPX","track.gpx",cookie?403:401);
    }
    const photo=await upload(admin,original,"PHOTO","../../photo.jpg");
    const png=await sharp(original).png().toBuffer(),webp=await sharp(original).webp().toBuffer();
    await upload(admin,png,"PHOTO","photo.png");await upload(admin,webp,"PHOTO","photo.webp");
    for(const bad of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),Buffer.from("<script>alert(1)</script>"),original.subarray(0,100)])await upload(admin,bad,"PHOTO","bad.jpg",422);
    await upload(admin,Buffer.alloc(MAX_FILE_BYTES+1),"PHOTO","large.jpg",422);
    await upload(admin,Buffer.alloc(MAX_FILE_BYTES+1),"GPX","large.gpx",422);
    const own={url:photo.url,assetId:photo.id,origin:"OWN",source:"",attribution:"",license:"",licenseUrl:""};
    const p=await result(await request("/api/admin/catalog/peaks",admin,"POST",{...fixture,photos:[own]}),201,"published peak without source or external photo metadata");peaks.push(p.id);
    let body={...fixture,slug:prefix+"-route",photos:[own],peakId:p.id,durationHours:2.5};
    const r=await result(await request("/api/admin/catalog/routes",admin,"POST",body),201,"published route without source");routes.push(r.id);
    check(p.informationSource===null&&r.informationSource===null,"empty information sources saved as null");
    await db.route.update({where:{id:r.id},data:{routeType:"LOOP"}});
    const edit=async(patch:object,status=200)=>result(await request("/api/admin/catalog/routes/"+r.id,admin,"PUT",{...body,...patch}),status,"route update");
    check((await edit({descriptionEn:"Changed without route type"})).routeType==="LOOP","editing other fields preserves hidden route type");
    await edit({informationSource:"ftp://example.com"},422);
    check((await edit({informationSource:"http://example.com/info"})).informationSource==="http://example.com/info","HTTP source accepted");
    await edit({informationSource:"   "});
    const attributed={url:"/images/furmanov.jpg",source:"https://commons.wikimedia.org/wiki/File:Furmanov_peak_with_view_on_Talgar_peak.jpg",attribution:"Nikita Mikhailovskiy",license:"CC BY-SA 4.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/"};
    const attributedResult=await edit({photos:[own,attributed]});
    check(["source","attribution","license","licenseUrl"].every(key=>attributedResult.photos[1][key]===attributed[key as keyof typeof attributed]),"existing attribution and license preserved");
    await edit({photos:Array(11).fill(own)},422);
    await edit({photos:[{...own,assetId:randomUUID(),url:"/api/files/"+randomUUID()}]},422);
    check((await request(photo.url)).ok,"published uploaded photograph readable by visitor");
    await result(await request("/api/admin/catalog/peaks/"+p.id,admin,"PUT",{...fixture,photos:[own],collectionIds:["alatau-15"]}),200,"Admin adds peak to collection");
    check((await(await request("/api/catalog/routes?collection=alatau-15&q="+prefix)).json()).some((x:{id:string})=>x.id===r.id),"route inherits collection through peak");
    await result(await request("/api/admin/catalog/peaks/"+p.id,admin,"PUT",{...fixture,photos:[own],collectionIds:[]}),200,"Admin removes peak from collection");
    check(!(await(await request("/api/catalog/routes?collection=alatau-15&q="+prefix)).json()).some((x:{id:string})=>x.id===r.id),"collection filter excludes removed member");
    await result(await request("/api/admin/catalog/peaks/"+p.id,admin,"PUT",{...fixture,photos:[own],collectionIds:["missing"]}),422,"unknown collection rejected");
    await result(await request("/api/admin/catalog/peaks/"+p.id,admin,"PUT",{...fixture,photos:[own],collectionIds:["alatau-15"]}),200,"restore own fixture membership");
    const track=await upload(admin,gpx,"GPX","real-track.gpx");
    const rte=await upload(admin,Buffer.from('<gpx version="1.0"><rte><rtept lat="-90" lon="180"/></rte></gpx>'),"GPX","route-points.gpx");
    for(const bad of ['<gpx version="1.1"><trk>','<!DOCTYPE gpx [<!ENTITY x SYSTEM "file:///etc/passwd">]><gpx version="1.1">&x;</gpx>','<gpx version="1.1"><rte><rtept lat="91" lon="77"/></rte></gpx>','<gpx version="1.1"><rte><rtept lat="NaN" lon="77"/></rte></gpx>'])await upload(admin,Buffer.from(bad),"GPX","invalid.gpx",422);
    await upload(admin,Buffer.from('<gpx version="1.1"><wpt lat="43" lon="77"/></gpx>'),"GPX","waypoints-only.gpx");
    await upload(admin,gpx,"GPX","track.xml",422);
    check((await request(track.url)).status===404,"unattached GPX private by direct URL");
    await edit({gpxAssetId:track.id,status:"DRAFT"});
    for(const cookie of ["",cookies.Tourist,cookies.Guide])check((await request(track.url,cookie)).status===404,"draft GPX denied to non-Admin");
    check((await request(track.url,admin)).ok,"Admin can preview draft GPX");
    await edit({gpxAssetId:track.id});
    const download=await request(track.url);check(download.ok&&download.headers.get("content-disposition")?.startsWith("attachment;")&&download.headers.get("cache-control")?.includes("no-store"),"published GPX downloads with no-store and attachment headers");
    check(bytesHash(new Uint8Array(await download.arrayBuffer()))===bytesHash(gpx),"GPX bytes not rewritten");
    const before=await db.route.findUniqueOrThrow({where:{id:r.id}});
    await edit({gpxAssetId:rte.id},422);await edit({gpxAssetId:null},422);
    check((await db.route.findUniqueOrThrow({where:{id:r.id}})).gpxAssetId===before.gpxAssetId,"unconfirmed replacement or detach changes nothing");
    await edit({gpxAssetId:rte.id,confirmGpx:track.id});check((await request(track.url)).status===404,"replaced file no longer public");
    await edit({gpxAssetId:null,confirmGpx:rte.id});check((await request(rte.url)).status===404,"detached file no longer public");
    await edit({gpxAssetId:track.id,status:"ARCHIVED"});check((await request(track.url)).status===404,"archived GPX private");
    const final=await edit({gpxAssetId:track.id});check(final.durationHours===2.5&&final.routeType==="LOOP","GPX never changes manual measurements or hidden route type");
    body={...body,informationSource:""};
    check(hash([await db.user.findMany({where:{id:{notIn:users}},orderBy:{id:"asc"}}),await db.account.findMany({where:{userId:{notIn:users}},orderBy:{id:"asc"}}),await db.peak.findMany({where:{id:{notIn:peaks}},orderBy:{id:"asc"}}),await db.route.findMany({where:{id:{notIn:routes}},orderBy:{id:"asc"}})])===baseline,"all existing accounts, peaks, routes and sources preserved");
    const files=[];for(const file of [photo,track]){const response=await request(file.url);files.push({id:file.id,hash:bytesHash(new Uint8Array(await response.arrayBuffer()))});}
    await mkdir(".auth-test",{recursive:true});await writeFile(marker,JSON.stringify({routes,peaks,assets,users,files,gpxId:track.id}));keep=true;
  }
  console.log(`Completed ${checks} upload checks${keep?'; restart app and run test:uploads -- after-restart':''}.`);
}finally{if(!keep&&!process.argv.includes("after-restart"))await cleanup(routes,peaks,assets,users);await db.$disconnect();}
