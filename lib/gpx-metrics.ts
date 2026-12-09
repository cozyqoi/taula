import type { GpxTrack,GpxData,GpxPoint } from "./gpx";
export const metricFields=["distanceKm","elevationGainM","elevationLossM","elevationMinM","elevationMaxM"] as const;
export type MetricField=typeof metricFields[number];
export type GpxMetrics=Record<MetricField,number|null>&{elevationComplete:boolean;elevationPoints:number;pointCount:number};
export const GPX_METRIC_ALGORITHM="haversine-deadband-3m-v1";
export type MetricSource={kind:"MANUAL"}|{kind:"GPX";assetId:string;sha256:string;trackId:string;algorithm:string;partial:boolean;elevationComplete?:boolean};
export type MetricSources=Partial<Record<MetricField,MetricSource>>;
export type GpxAnalysis={assetId:string;sha256:string;tracks:{id:string;kind:string;name:string;pointCount:number}[];selectedId:string|null;metrics:GpxMetrics|null};
export function geographicDistance(a:GpxPoint,b:GpxPoint){const rad=Math.PI/180,h=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;return 6371008.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));}
const round=(value:number,digits:number)=>Number(value.toFixed(digits));
/** Each segment is independent. Accepted elevation changes are measured from the
 * last accepted height, with a 3 m deadband. Sub-threshold residuals are ignored.
 * Missing heights reset the anchor and make full gain/loss unavailable.
 */
export function calculateGpxMetrics(track:GpxTrack):GpxMetrics {
  let distance=0,edges=0,gain=0,loss=0,known=0,count=0,min=Infinity,max=-Infinity;
  for(let s=0;s<track.segments.length;s++){
    const segment=track.segments[s];let anchor:number|null=null;
    for(let i=0;i<segment.length;i++){
      count++;if(i){distance+=geographicDistance(segment[i-1],segment[i]);edges++;}
      const height=track.elevations[s]?.[i]??null;
      if(height===null){anchor=null;continue;}known++;min=Math.min(min,height);max=Math.max(max,height);
      if(anchor===null){anchor=height;continue;}const delta=height-anchor;
      if(Math.abs(delta)>=3){if(delta>0)gain+=delta;else loss-=delta;anchor=height;}
    }
  }
  const complete=known===count&&count>0;
  return {distanceKm:edges?round(distance/1000,3):null,elevationGainM:complete&&edges?round(gain,1):null,elevationLossM:complete&&edges?round(loss,1):null,elevationMinM:known?round(min,1):null,elevationMaxM:known?round(max,1):null,elevationComplete:complete,elevationPoints:known,pointCount:count};
}
export function analyseTracks(data:GpxData,selectedId?:string|null){const selected=selectedId?data.tracks.find(t=>t.id===selectedId):data.tracks.length===1?data.tracks[0]:null;return {tracks:data.tracks.map(t=>({id:t.id,kind:t.kind,name:t.name,pointCount:t.segments.reduce((n,s)=>n+s.length,0)})),selectedId:selected?.id??null,metrics:selected?calculateGpxMetrics(selected):null};}
