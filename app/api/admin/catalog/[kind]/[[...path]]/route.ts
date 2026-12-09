import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { CatalogError, validateCatalog } from "@/lib/catalog-validation";
import { revalidatePath } from "next/cache";
import { peakInclude,routeInclude } from "@/lib/catalog-includes";
import { routeMetricUpdate } from "@/lib/gpx-analysis";
type Context={params:Promise<{kind:string;path?:string[]}>};
async function handle(request:Request,context:Context) {
  const actor=await currentUser();
  if(!actor||actor.role!=="Admin")return Response.json({code:"forbidden"},{status:actor?403:401});
  const {kind,path=[]}=await context.params;
  if((kind!=="peaks"&&kind!=="routes")||path.length>1)return Response.json({code:"missing"},{status:404});
  const id=path[0];
  try {
    if(request.method==="GET") {
      const item=kind==="peaks" ? id?await db.peak.findUnique({where:{id},include:peakInclude}):await db.peak.findMany({orderBy:{updatedAt:"desc"},include:peakInclude})
        :id?await db.route.findUnique({where:{id},include:routeInclude}):await db.route.findMany({orderBy:{updatedAt:"desc"},include:routeInclude});
      return Response.json(item??{code:"missing"},{status:item?200:404,headers:{"Cache-Control":"no-store"}});
    }
    // Cookie-authenticated writes must originate from this application, including direct requests.
    if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL??request.url).origin)
      return Response.json({code:"forbidden"},{status:403});
    if(request.method==="DELETE") {
      if(!id)return Response.json({code:"missing"},{status:404});
      const body=await request.json();if(body.confirm!==id)throw new CatalogError("confirmation");
      // FK RESTRICT also protects against a route being linked concurrently with deletion.
      if(kind==="peaks")await db.peak.delete({where:{id}});else await db.route.delete({where:{id}});
    } else {
      if((request.method==="POST"&&id)||(request.method==="PUT"&&!id))throw new CatalogError("invalid");
      const raw=await request.text();if(raw.length>300000)throw new CatalogError("invalid");
      const body=JSON.parse(raw),validated=validateCatalog(body,kind);
      const result=await db.$transaction(async tx=>{
        if(id&&kind==="routes")await tx.$queryRaw`SELECT id FROM "Route" WHERE id=${id} FOR UPDATE`;
        for(const photo of validated.data.photos)if(photo.assetId&&!await tx.uploadAsset.findFirst({where:{id:photo.assetId,kind:"PHOTO"}}))throw new CatalogError("invalidPhoto","photos");
        if(validated.kind==="peaks"){
          let memberships;
          if(body.collectionIds!==undefined){
            if(!Array.isArray(body.collectionIds)||body.collectionIds.length>100||body.collectionIds.some((v:unknown)=>typeof v!=="string"||v.length>128))throw new CatalogError("invalid","collections");
            const ids=[...new Set<string>(body.collectionIds)];
            if(await tx.collection.count({where:{id:{in:ids}}})!==ids.length)throw new CatalogError("invalid","collections");
            memberships={...(id?{deleteMany:{}}:{}),create:ids.map(collectionId=>({collectionId}))};
          }
          const data={...validated.data,...(memberships?{memberships}:{})};
          return id?tx.peak.update({where:{id},data,include:peakInclude}):tx.peak.create({data,include:peakInclude});
        }
        let gpxAssetId:string|null|undefined;
        if(body.gpxAssetId!==undefined){
          if(body.gpxAssetId!==null&&(typeof body.gpxAssetId!=="string"||body.gpxAssetId.length>128))throw new CatalogError("invalidGpx");
          gpxAssetId=body.gpxAssetId||null;
          const existing=id?await tx.route.findUnique({where:{id},select:{gpxAssetId:true}}):null;
          if(existing?.gpxAssetId&&existing.gpxAssetId!==gpxAssetId&&body.confirmGpx!==existing.gpxAssetId)throw new CatalogError("confirmGpx");
          if(gpxAssetId){
            if(!await tx.uploadAsset.findFirst({where:{id:gpxAssetId,kind:"GPX"}}))throw new CatalogError("invalidGpx");
            if(await tx.route.findFirst({where:{gpxAssetId,...(id?{id:{not:id}}:{})}}))throw new CatalogError("gpxInUse");
          }
        }
        const existing=id?await tx.route.findUnique({where:{id},select:{gpxAssetId:true}}):null;
        const metrics=await routeMetricUpdate(tx,id,body,validated.data,gpxAssetId===undefined?existing?.gpxAssetId??null:gpxAssetId);
        validateCatalog({...body,...metrics},"routes");
        const data={...validated.data,...metrics,...(gpxAssetId!==undefined?{gpxAssetId}:{})};
        return id?tx.route.update({where:{id},data,include:routeInclude}):tx.route.create({data,include:routeInclude});
      });
      revalidatePath("/routes","layout");revalidatePath("/peaks","layout");revalidatePath("/admin");
      return Response.json(result,{status:id?200:201});
    }
    revalidatePath("/routes","layout");revalidatePath("/peaks","layout");revalidatePath("/admin");
    return Response.json({code:"deleted"});
  }catch(error) {
    if(error instanceof CatalogError)return Response.json({code:error.code,field:error.field},{status:422});
    const code=(error as {code?:string}).code;
    if(code==="P2002")return Response.json({code:"duplicate",field:"slug"},{status:409});
    if(code==="P2003")return Response.json({code:request.method==="DELETE"?"dependencies":"peakMissing"},{status:409});
    if(code==="P2025")return Response.json({code:"missing"},{status:404});
    if(error instanceof SyntaxError)return Response.json({code:"invalid"},{status:422});
    console.error("Catalog operation failed",error);
    return Response.json({code:"unavailable"},{status:503});
  }
}
export const GET=handle,POST=handle,PUT=handle,DELETE=handle;
