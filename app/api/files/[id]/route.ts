import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { readUpload } from "@/lib/upload-storage";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[a-f0-9-]{36}$/.test(id))return new Response(null,{status:404});
  const asset=await db.uploadAsset.findUnique({where:{id}});if(!asset)return new Response(null,{status:404});
  let published=asset.kind==="GPX"
    ?!!await db.route.findFirst({where:{gpxAssetId:id,status:"PUBLISHED"},select:{id:true}})
    :!!(await db.route.findFirst({where:{status:"PUBLISHED",photos:{array_contains:[{assetId:id}]}},select:{id:true}})??await db.peak.findFirst({where:{status:"PUBLISHED",photos:{array_contains:[{assetId:id}]}},select:{id:true}}));
  if(!published&&asset.kind==="PHOTO")published=!!await db.guideProfile.findFirst({where:{photoAssetId:id,status:"PUBLISHED",user:{role:"Guide"}},select:{userId:true}});
  if(!published&&asset.kind==="PHOTO")published=!!await db.equipment.findFirst({where:{status:"PUBLISHED",photos:{array_contains:[{assetId:id}]}},select:{id:true}});
  if(!published){
    const actor=await currentUser();
    const ownPhoto=actor?.role==="Guide"&&asset.kind==="PHOTO"&&(asset.uploadedById===actor.id||!!await db.guideProfile.findFirst({where:{userId:actor.id,photoAssetId:id},select:{userId:true}}));
    if(actor?.role!=="Admin"&&!ownPhoto)return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
  }
  try{
    const bytes=await readUpload(asset.storageKey);
    const headers:Record<string,string>={"Content-Type":asset.contentType,"Content-Length":String(bytes.length),"X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store","Content-Security-Policy":"default-src 'none'; sandbox"};
    if(asset.kind==="GPX")headers["Content-Disposition"]=`attachment; filename="track.gpx"; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`;
    return new Response(new Uint8Array(bytes),{headers});
  }catch{return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});}
}
