import { SaxesParser } from "saxes";
import { MAX_FILE_BYTES } from "./upload-limits";

export const GPX_LIMITS={points:100000,segments:2048,elements:600000,depth:64,displayVertices:12000,displayWaypoints:2000} as const;
export type GpxPoint=[number,number]; // latitude, longitude
export type GpxTrack={id:string;kind:"trk"|"rte";name:string;segments:GpxPoint[][];elevations:(number|null)[][]};
export type GpxData={segments:GpxPoint[][];waypoints:GpxPoint[];pointCount:number;tracks:GpxTrack[]};
export type GpxGeometry=Omit<GpxData,"tracks">&{bounds:[GpxPoint,GpxPoint];start:GpxPoint|null;finish:GpxPoint|null;closed:boolean;displayPointCount:number;simplified:boolean};
export type RouteGeometry={assetId:string|null;geometry:GpxGeometry|null;selectionRequired?:boolean;coordinates:{kind:"start"|"finish";point:GpxPoint}[]};
export class GpxError extends Error {constructor(){super("invalidGpx");}}

/** One bounded, namespace-aware parser for upload validation and map geometry.
 * Track names are bounded plain text; elevations stay on the server. No timestamps.
 */
export function parseGpx(bytes:Uint8Array):GpxData {
  try{
    if(!bytes.byteLength||bytes.byteLength>MAX_FILE_BYTES)throw new GpxError();
    const xml=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    if(/<!\s*(DOCTYPE|ENTITY)/i.test(xml))throw new GpxError();
    const parser=new SaxesParser({xmlns:true}),stack:{local:string;uri:string}[]=[];
    const segments:GpxPoint[][]=[],waypoints:GpxPoint[]=[];
    const tracks:GpxTrack[]=[],indices={trk:0,rte:0};
    let rootNamespace="",pointCount=0,elements=0,segmentCount=0,line:GpxPoint[]|null=null,heights:(number|null)[]|null=null,track:GpxTrack|null=null,capture:"name"|"ele"|null=null,text="";
    parser.on("doctype",()=>{throw new GpxError();});
    parser.on("error",()=>{throw new GpxError();});
    parser.on("opentag",tag=>{
      stack.push({local:tag.local,uri:tag.uri});
      if(stack.length>GPX_LIMITS.depth||++elements>GPX_LIMITS.elements)throw new GpxError();
      if(stack.length===1){
        if(tag.local!=="gpx"||!["1.0","1.1"].includes(tag.attributes.version?.value)||!["","http://www.topografix.com/GPX/1/0","http://www.topografix.com/GPX/1/1"].includes(tag.uri))throw new GpxError();
        rootNamespace=tag.uri;
      }
      const path=stack.map(t=>t.local).join("/"),native=stack.every(t=>t.uri===rootNamespace);
      if(native&&(path==="gpx/trk"||path==="gpx/rte")){
        const kind=tag.local as "trk"|"rte";track={id:`${kind}:${indices[kind]++}`,kind,name:"",segments:[],elevations:[]};tracks.push(track);
      }
      if(native&&(path==="gpx/trk/trkseg"||path==="gpx/rte")){
        if(++segmentCount>GPX_LIMITS.segments)throw new GpxError();
        line=[];heights=[];segments.push(line);track?.segments.push(line);track?.elevations.push(heights);
      }
      if(native&&["gpx/trk/name","gpx/rte/name"].includes(path)){capture="name";text="";}
      if(native&&["gpx/trk/trkseg/trkpt/ele","gpx/rte/rtept/ele"].includes(path)){capture="ele";text="";}
      if(["trkpt","rtept","wpt"].includes(tag.local)){
        const expected={trkpt:"gpx/trk/trkseg/trkpt",rtept:"gpx/rte/rtept",wpt:"gpx/wpt"}[tag.local];
        if(!native||path!==expected||++pointCount>GPX_LIMITS.points)throw new GpxError();
        const point=[] as number[];
        for(const [key,min,max] of [["lat",-90,90],["lon",-180,180]] as const){
          const raw=tag.attributes[key]?.value;
          if(typeof raw!=="string"||!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(raw)||!Number.isFinite(Number(raw))||Number(raw)<min||Number(raw)>max)throw new GpxError();
          point.push(Number(raw));
        }
        if(tag.local==="wpt")waypoints.push(point as GpxPoint);
        else {if(!line||!heights)throw new GpxError();line.push(point as GpxPoint);heights.push(null);}
      }
    });
    parser.on("text",value=>{if(capture){text+=value;if(text.length>(capture==="name"?512:64))throw new GpxError();}});
    parser.on("cdata",value=>{if(capture){text+=value;if(text.length>(capture==="name"?512:64))throw new GpxError();}});
    parser.on("closetag",()=>{
      const path=stack.map(t=>t.local).join("/");
      if(capture==="name"&&["gpx/trk/name","gpx/rte/name"].includes(path)){if(track)track.name=text.trim();capture=null;}
      if(capture==="ele"&&["gpx/trk/trkseg/trkpt/ele","gpx/rte/rtept/ele"].includes(path)){
        const raw=text.trim();if(raw){if(!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(raw)||!Number.isFinite(Number(raw))||Number(raw)<-12000||Number(raw)>100000)throw new GpxError();if(heights)heights[heights.length-1]=Number(raw);}capture=null;
      }
      if(path==="gpx/trk/trkseg"||path==="gpx/rte"){line=null;heights=null;}
      if(path==="gpx/trk"||path==="gpx/rte")track=null;stack.pop();
    });
    parser.write(xml).close();if(!pointCount)throw new GpxError();
    return {segments:segments.filter(s=>s.length),waypoints,pointCount,tracks:tracks.filter(t=>t.segments.some(s=>s.length))};
  }catch{throw new GpxError();}
}

export function selectGpxTrack(data:GpxData,id?:string|null):GpxData|null {
  const track=id?data.tracks.find(t=>t.id===id):data.tracks.length===1?data.tracks[0]:null;
  if(!track)return null;
  return {tracks:[track],segments:track.segments.filter(s=>s.length),waypoints:data.waypoints,pointCount:track.segments.reduce((n,s)=>n+s.length,0)+data.waypoints.length};
}

export function pointsCoincide(a:GpxPoint,b:GpxPoint){
  // Same location within 5 m (GPX rounding can make a loop's endpoints slightly different).
  const rad=Math.PI/180,dLat=(a[0]-b[0])*rad,dLon=(a[1]-b[1])*rad;
  const h=Math.sin(dLat/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLon/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))))<=5;
}

/** Linear-time display sampling. Preserve all segment endpoints, file order and
 * original full-geometry bounds. Never rewrite or connect the stored GPX.
 */
export function displayGpx(data:GpxData):GpxGeometry {
  let south=90,west=180,north=-90,east=-180;
  for(const points of [...data.segments,data.waypoints])for(const [lat,lon] of points){south=Math.min(south,lat);north=Math.max(north,lat);west=Math.min(west,lon);east=Math.max(east,lon);}
  const mandatory=data.segments.reduce((n,s)=>n+Math.min(2,s.length),0);
  const interiors=data.segments.reduce((n,s)=>n+Math.max(0,s.length-2),0),budget=GPX_LIMITS.displayVertices-mandatory;
  const stride=Math.max(1,Math.ceil(interiors/budget));let seen=0;
  const segments=data.segments.map(s=>s.filter((_,i)=>i===0||i===s.length-1||seen++%stride===0));
  const waypointStride=Math.max(1,Math.ceil((data.waypoints.length-2)/(GPX_LIMITS.displayWaypoints-2)));
  const waypoints=data.waypoints.filter((_,i)=>i===0||i===data.waypoints.length-1||(i-1)%waypointStride===0);
  const start=data.segments[0]?.[0]??null,last=data.segments.at(-1),finish=last?.at(-1)??null;
  const displayPointCount=segments.reduce((n,s)=>n+s.length,0)+waypoints.length;
  return {segments,waypoints,pointCount:data.pointCount,displayPointCount,simplified:displayPointCount<data.pointCount,bounds:[[south,west],[north,east]],start,finish,closed:!!start&&!!finish&&pointsCoincide(start,finish)};
}
