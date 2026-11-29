import { hikeApi } from "@/lib/hike-api";
import { HikeError } from "@/lib/hikes";
import { almatyDay } from "@/lib/hike-shared";
import { db } from "@/lib/db";
type Context={params:Promise<{routeId:string}>};
async function handle(request:Request,{params}:Context){const {routeId}=await params;return hikeApi(request,async(actor,body)=>{
  if(actor.role!=="Tourist")throw new HikeError("forbidden",403);
  const where={touristId_routeId:{touristId:actor.id,routeId}};
  if(request.method==="GET")return db.routeCompletion.findUnique({where});
  if(request.method==="DELETE") {await db.routeCompletion.deleteMany({where:{touristId:actor.id,routeId}});return {code:"saved"};}
  if(!await db.route.findFirst({where:{id:routeId,status:"PUBLISHED"}}))throw new HikeError("missing",404);
  const value=body.completedOn;
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new HikeError("invalid");
  const date=new Date(value+"T00:00:00Z");
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value||value<"1900-01-01"||value>almatyDay())throw new HikeError("date",422);
  return db.routeCompletion.upsert({where,create:{touristId:actor.id,routeId,completedOn:date},update:{completedOn:date}});
});}
export const GET=handle,PUT=handle,DELETE=handle;
