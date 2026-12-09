import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { analyseAsset } from "@/lib/gpx-analysis";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const headers={"Cache-Control":"private, no-store"};const actor=await currentUser();if(actor?.role!=="Admin")return Response.json({code:"forbidden"},{status:actor?403:401,headers});
  const {id}=await params;if(!/^[a-f0-9-]{36}$/.test(id))return Response.json({code:"invalidGpx"},{status:404,headers});
  try{return Response.json(await analyseAsset(db,id,new URL(request.url).searchParams.get("track")),{headers});}catch{return Response.json({code:"invalidGpx"},{status:422,headers});}
}
