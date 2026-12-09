import "server-only";
import { createHash } from "node:crypto";
import { parseGpx } from "./gpx";
import { analyseTracks,metricFields,GPX_METRIC_ALGORITHM,type GpxAnalysis,type MetricSources,type MetricField } from "./gpx-metrics";
import { readUpload } from "./upload-storage";
import { MAX_FILE_BYTES } from "./upload-limits";
import { CatalogError } from "./catalog-validation";
import type { Prisma } from "@/generated/prisma/client";
export async function analyseAsset(tx:Prisma.TransactionClient,assetId:string,trackId?:string|null):Promise<GpxAnalysis>{
  const asset=await tx.uploadAsset.findUnique({where:{id:assetId},select:{kind:true,storageKey:true}});if(asset?.kind!=="GPX")throw new CatalogError("invalidGpx");
  const bytes=await readUpload(asset.storageKey,MAX_FILE_BYTES);
  try{return {assetId,sha256:createHash("sha256").update(bytes).digest("hex"),...analyseTracks(parseGpx(bytes),trackId)};}catch{throw new CatalogError("invalidGpx");}
}
type Metrics=Record<MetricField,number|null>;
export async function routeMetricUpdate(tx:Prisma.TransactionClient,id:string|undefined,body:Record<string,unknown>,values:Metrics,assetId:string|null){
  const old=id?await tx.route.findUnique({where:{id}}):null;
  const changed=assetId!==(old?.gpxAssetId??null);
  const requested=body.gpxTrackId===undefined?(changed?null:old?.gpxTrackId):body.gpxTrackId;
  if(requested!==null&&requested!==undefined&&(typeof requested!=="string"||! /^(trk|rte):\d{1,6}$/.test(requested)))throw new CatalogError("gpxSelection","gpxTrackId");
  const apply=body.applyGpx as {sha256?:unknown;fields?:unknown}|undefined;
  if(apply!==undefined&&(!apply||typeof apply!=="object"||Array.isArray(apply)||!Array.isArray(apply.fields)||apply.fields.some(f=>!metricFields.includes(f))))throw new CatalogError("invalid","applyGpx");
  if(body.manualMetricFields!==undefined&&(!Array.isArray(body.manualMetricFields)||body.manualMetricFields.some(f=>!metricFields.includes(f))))throw new CatalogError("invalid");
  let analysis:GpxAnalysis|null=null;
  if(assetId&&(changed||apply||requested!==old?.gpxTrackId))analysis=await analyseAsset(tx,assetId,requested as string|null);
  if(analysis&&analysis.tracks.length&&!analysis.selectedId)throw new CatalogError("gpxSelection","gpxTrackId");
  const trackId=assetId?(analysis?.selectedId??requested??null) as string|null:null;
  if(apply&&(!analysis||apply.sha256!==analysis.sha256||!analysis.selectedId))throw new CatalogError("staleGpx","gpxTrackId");
  const oldSources=(old?.metricSources??{}) as MetricSources,sources:MetricSources={};const data={...values};
  for(const key of metricFields){
    const manual=Array.isArray(body.manualMetricFields)&&body.manualMetricFields.includes(key);
    if(apply&&(apply.fields as MetricField[]).includes(key)&&!manual){
      const calculated=analysis!.metrics?.[key]??null;
      if(calculated===null)throw new CatalogError("gpxUnavailable",key);
      data[key]=calculated;sources[key]={kind:"GPX",assetId:assetId!,sha256:analysis!.sha256,trackId:analysis!.selectedId!,algorithm:GPX_METRIC_ALGORITHM,elevationComplete:analysis!.metrics!.elevationComplete,partial:(key==="elevationMinM"||key==="elevationMaxM")&&!analysis!.metrics!.elevationComplete};
    }else if(oldSources[key]?.kind==="GPX"&&!manual&&old&&data[key]===old[key]){
      const source=oldSources[key];if(source.assetId===assetId&&source.trackId===trackId&&(!analysis||analysis.sha256===source.sha256)){sources[key]=source;}
      else {data[key]=null;sources[key]={kind:"MANUAL"};}
    }else sources[key]={kind:"MANUAL"};
  }
  return {...data,gpxTrackId:trackId,metricSources:sources as Prisma.InputJsonValue};
}
