import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { readUpload } from "@/lib/upload-storage";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[a-f0-9-]{36}$/.test(id))return new Response(null,{status:404});
  const asset=await db.uploadAsset.findUnique({where:{id}});if(!asset)return new Response(null,{status:404});
  const published=asset.kind==="GPX"
    ?!!await db.route.findFirst({where:{gpxAssetId:id,status:"PUBLISHED"},select:{id:true}})
    :!!(await db.route.findFirst({where:{status:"PUBLISHED",photos:{array_contains:[{assetId:id}]}},select:{id:true}})??await db.peak.findFirst({where:{status:"PUBLISHED",photos:{array_contains:[{assetId:id}]}},select:{id:true}}));
  if(!published&&(await currentUser())?.role!=="Admin")return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
  try{
    const bytes=await readUpload(asset.storageKey);
    const headers:Record<string,string>={"Content-Type":asset.contentType,"Content-Length":String(bytes.length),"X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store","Content-Security-Policy":"default-src 'none'; sandbox"};
    if(asset.kind==="GPX")headers["Content-Disposition"]=`attachment; filename="track.gpx"; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`;
    return new Response(new Uint8Array(bytes),{headers});
  }catch{return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});}
}
