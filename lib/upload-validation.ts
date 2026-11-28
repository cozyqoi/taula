import sharp from "sharp";
import { SaxesParser } from "saxes";
import { CatalogError } from "./catalog-validation";
export { MAX_FILE_BYTES } from "./upload-limits";
export async function validatePhoto(bytes:Buffer){
  try{
    const image=sharp(bytes,{limitInputPixels:40000000,failOn:"warning"});
    const info=await image.metadata();
    if(!["jpeg","png","webp"].includes(info.format??"")||(info.pages??1)>1||!info.width||!info.height||info.width>12000||info.height>12000)throw new Error();
    // Full decode + re-encode also rejects truncated files and strips EXIF and appended payloads.
    return await image.rotate().webp({quality:90}).toBuffer();
  }catch{throw new CatalogError("invalidPhoto");}
}
export function validateGpx(bytes:Buffer){
  try{
    const xml=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    if(/<!\s*(DOCTYPE|ENTITY)/i.test(xml))throw new Error();
    const parser=new SaxesParser({xmlns:true});const stack:string[]=[];let points=0,rootNamespace="";
    parser.on("doctype",()=>{throw new Error();});
    parser.on("error",()=>{throw new Error();});
    parser.on("opentag",tag=>{
      stack.push(tag.local);
      if(stack.length>64)throw new Error();
      if(stack.length===1){
        const version=tag.attributes.version?.value;
        if(tag.local!=="gpx"||!["1.0","1.1"].includes(version)||!["","http://www.topografix.com/GPX/1/0","http://www.topografix.com/GPX/1/1"].includes(tag.uri))throw new Error();
        rootNamespace=tag.uri;
      }
      if(["trkpt","rtept","wpt"].includes(tag.local)){
        if(tag.uri!==rootNamespace)throw new Error();
        for(const[key,min,max]of [["lat",-90,90],["lon",-180,180]] as const){
          const raw=tag.attributes[key]?.value;
          if(typeof raw!=="string"||!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(raw)||!Number.isFinite(Number(raw))||Number(raw)<min||Number(raw)>max)throw new Error();
        }
        const path=stack.join("/");
        if((tag.local==="trkpt"&&path!=="gpx/trk/trkseg/trkpt")||(tag.local==="rtept"&&path!=="gpx/rte/rtept")||(tag.local==="wpt"&&path!=="gpx/wpt"))throw new Error();
        if(tag.local!=="wpt")points++;
        if(points>100000)throw new Error();
      }
    });
    parser.on("closetag",()=>{stack.pop();});parser.write(xml).close();
    if(!points)throw new Error();
  }catch{throw new CatalogError("invalidGpx");}
}
