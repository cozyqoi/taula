import { hikeApi } from "@/lib/hike-api";
import { db } from "@/lib/db";
import { hikeDTO,hikeInclude,HikeError,saveHike } from "@/lib/hikes";
export async function GET(request:Request){return hikeApi(request,async actor=>{
  if(!["Guide","Admin"].includes(actor.role))throw new HikeError("forbidden",403);
  return (await db.hike.findMany({where:actor.role==="Admin"?{}:{guideId:actor.id},include:hikeInclude,orderBy:{startsAt:"desc"}})).map(hikeDTO);
});}
export async function POST(request:Request){return hikeApi(request,(actor,body)=>saveHike(actor,body));}
