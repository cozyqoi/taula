import assert from "node:assert/strict";
import { readFile,writeFile } from "node:fs/promises";
const marker=".auth-test/route-map-test.json",state=JSON.parse(await readFile(marker,"utf8")),base="http://localhost:3003";
assert.match(state.schema,/^taula_map_test_[a-f0-9]{32}$/);
let checks=0;
function check(v:unknown,label:string){assert.ok(v,label);checks++;console.log("PASS "+label);}
async function api(url:string,who="admin",method="GET",body?:unknown,status=200){const r=await fetch(base+url,{method,headers:{Origin:base,...(who?{Cookie:state.users[who].cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});const v=await r.json();check(r.status===status,`${method} ${url} -> ${status} (${v.code??"ok"})`);return v;}
const xml=(extra="")=>`<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Synthetic main</name><trkseg><trkpt lat="0" lon="0"><ele>-10</ele></trkpt><trkpt lat="0" lon="0.001"><ele>0</ele></trkpt><trkpt lat="0" lon="0.002"><ele>-5</ele></trkpt></trkseg></trk>${extra}</gpx>`;
async function upload(source:string){const form=new FormData();form.set("kind","GPX");form.set("file",new File([source],"synthetic-metrics.gpx",{type:"application/gpx+xml"}));const r=await fetch(base+"/api/admin/uploads",{method:"POST",headers:{Origin:base,Cookie:state.users.admin.cookie},body:form});check(r.status===201,"safe upload");return r.json();}
const original=await api(`/api/admin/catalog/routes/${state.routes.normal.id}`),asset=await upload(xml()),analysisPath=`/api/admin/gpx/${asset.id}/analysis`;
for(const [who,status] of [["",401],["guide",403],["tourist",403]] as const)await api(analysisPath,who,"GET",undefined,status);
const a=await api(analysisPath);check(a.metrics.distanceKm===.222&&a.metrics.elevationGainM===10&&a.metrics.elevationLossM===5&&a.metrics.elevationMaxM===0,"server measures original points and preserves zero/negative heights");
const suffix=Date.now().toString(36),body={...original,slug:"synthetic-metrics-test-"+suffix,gpxAssetId:asset.id,distanceKm:99,elevationGainM:999,durationHours:2.5};
let route=await api("/api/admin/catalog/routes","admin","POST",body,201);const url=`/api/admin/catalog/routes/${route.id}`;
state.routes.metrics={id:route.id,slug:route.slug,assetId:asset.id};await writeFile(marker,JSON.stringify(state));
check(route.distanceKm===99&&route.elevationGainM===999,"attachment alone preserves manual values");
const fields=["distanceKm","elevationGainM","elevationLossM","elevationMinM","elevationMaxM"],proof={sha256:a.sha256,fields};
route=await api(url,"admin","PUT",{...route,applyGpx:proof});check(route.distanceKm===.222&&route.elevationGainM===10&&route.elevationLossM===5&&route.durationHours===2.5,"apply ignores browser measurements; duration remains manual");check(route.metricSources.distanceKm.sha256===a.sha256&&route.metricSources.distanceKm.assetId===asset.id,"source identifies exact original asset and hash");
await api(url,"tourist","PUT",{...route,applyGpx:proof},403);
await api(url,"admin","PUT",{...route,applyGpx:{...proof,sha256:"stale"}},422);
route=await api(url,"admin","PUT",{...route,distanceKm:3.5,manualMetricFields:["distanceKm","elevationMinM"]});check(route.metricSources.distanceKm.kind==="MANUAL"&&route.metricSources.elevationMinM.kind==="MANUAL"&&route.metricSources.elevationGainM.kind==="GPX","manual edits including an equal value become manual");
const replacement=await upload(xml('<rte><name>Alternative</name><rtept lat="10" lon="10"><ele>500</ele></rtept><rtept lat="10" lon="10.001"><ele>520</ele></rtept></rte>'));
const multi=await api(`/api/admin/gpx/${replacement.id}/analysis`);check(multi.metrics===null&&multi.tracks.length===2,"alternatives are never summed or automatically selected");
await api(url,"admin","PUT",{...route,gpxAssetId:replacement.id,gpxTrackId:null,confirmGpx:asset.id},422);
route=await api(url,"admin","PUT",{...route,gpxAssetId:replacement.id,gpxTrackId:"rte:0",confirmGpx:asset.id});check(route.distanceKm===3.5&&route.elevationMinM===-10&&route.elevationGainM===null&&route.elevationMaxM===null,"replacement clears automatic metrics and retains manual values");
let geometry=await api(`/api/routes/${route.id}/geometry`,"");check(geometry.geometry.start[0]===10&&geometry.geometry.finish[1]===10.001&&geometry.geometry.segments.length===1,"map shows only selected alternative in file order");
const alternative=await api(`/api/admin/gpx/${replacement.id}/analysis?track=rte%3A0`);route=await api(url,"admin","PUT",{...route,applyGpx:{sha256:alternative.sha256,fields}});check(route.elevationGainM===20&&route.elevationMinM===500,"selected alternative alone supplies measurements");
route=await api(url,"admin","PUT",{...route,gpxAssetId:null,confirmGpx:replacement.id});check(fields.every(f=>route[f]===null),"detach clears applied automatic values");
geometry=await api(`/api/routes/${route.id}/geometry`,"");check(geometry.geometry===null,"detached geometry is unavailable");
// Leave a complete applied fixture for browser checks.
route=await api(url,"admin","PUT",{...route,gpxAssetId:asset.id,gpxTrackId:"trk:0",applyGpx:proof});
const partial=await upload('<gpx version="1.1"><trk><trkseg><trkpt lat="0" lon="0"><ele>0</ele></trkpt><trkpt lat="0" lon=".001"/><trkpt lat="0" lon=".002"><ele>-5</ele></trkpt></trkseg></trk></gpx>');
const pa=await api(`/api/admin/gpx/${partial.id}/analysis`);check(pa.metrics.elevationGainM===null&&pa.metrics.elevationLossM===null&&pa.metrics.elevationMinM===-5&&pa.metrics.elevationMaxM===0,"partial elevation advertises unavailable full ascent and descent");
const pr=await api("/api/admin/catalog/routes","admin","POST",{...body,slug:"synthetic-partial-metrics-"+suffix,gpxAssetId:partial.id,applyGpx:{sha256:pa.sha256,fields:["distanceKm","elevationMinM","elevationMaxM"]}},201);check(pr.metricSources.elevationMaxM.partial===true,"available-only extrema retain provenance qualifier");
await api(`/api/admin/catalog/routes/${pr.id}`,"admin","PUT",{...pr,applyGpx:{sha256:pa.sha256,fields:["elevationGainM"]}},422);
// Dedicated UI fixtures; only this disposable schema is used.
const eq=await api("/api/admin/equipment","admin","POST",{nameKk:"Synthetic kk",nameRu:"Synthetic ru",nameEn:"Synthetic en",descriptionKk:"Synthetic kk description",descriptionRu:"Synthetic ru description",descriptionEn:"Synthetic en description",category:"OTHER",variant:"",photos:original.photos,dailyPriceKzt:100,quantity:1,status:"DRAFT"});state.equipmentId=eq.id;
await writeFile(marker,JSON.stringify(state));
console.log(`GPX application integration: ${checks} checks passed`);
