import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { parseGpx,selectGpxTrack,displayGpx,GpxError,type RouteGeometry } from "@/lib/gpx";
import { readUpload } from "@/lib/upload-storage";
import { MAX_FILE_BYTES } from "@/lib/upload-limits";
import { CatalogError } from "@/lib/catalog-validation";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id))return Response.json({code:"missing"},{status:404,headers});
  const route=await db.route.findUnique({where:{id},select:{status:true,gpxAssetId:true,gpxTrackId:true,gpxAsset:{select:{kind:true,storageKey:true}},startLatitude:true,startLongitude:true,finishLatitude:true,finishLongitude:true}});
  if(!route||route.status!=="PUBLISHED"&&(await currentUser())?.role!=="Admin")return Response.json({code:"missing"},{status:404,headers});
  if(!route.gpxAssetId){
    const coordinates:RouteGeometry["coordinates"]=[];
    for(const kind of ["start","finish"] as const){const lat=route[`${kind}Latitude`],lon=route[`${kind}Longitude`];if(typeof lat==="number"&&typeof lon==="number"&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180)coordinates.push({kind,point:[lat,lon]});}
    return Response.json({assetId:null,geometry:null,coordinates} satisfies RouteGeometry,{headers});
  }
  try{
    if(route.gpxAsset?.kind!=="GPX")throw new GpxError();
    const parsed=parseGpx(await readUpload(route.gpxAsset.storageKey,MAX_FILE_BYTES));const selected=selectGpxTrack(parsed,route.gpxTrackId);
    if(parsed.tracks.length&&!selected)return Response.json({assetId:route.gpxAssetId,geometry:null,coordinates:[],selectionRequired:true} satisfies RouteGeometry,{headers});
    const geometry=displayGpx(selected??parsed);
    return Response.json({assetId:route.gpxAssetId,geometry,coordinates:[]} satisfies RouteGeometry,{headers});
  }catch(error){return Response.json({code:error instanceof GpxError||error instanceof CatalogError?"invalidGpx":"unavailable"},{status:422,headers});}
}
