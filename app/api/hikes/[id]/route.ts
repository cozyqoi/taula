import { hikeApi } from "@/lib/hike-api";
import { db } from "@/lib/db";
import { hikeDTO,hikeInclude,HikeError,lockHike,manages,saveHike } from "@/lib/hikes";
type Context={params:Promise<{id:string}>};
export async function GET(request:Request,{params}:Context){const {id}=await params;return hikeApi(request,async actor=>{
  const item=await db.hike.findUnique({where:{id},include:hikeInclude});
  if(!item)throw new HikeError("missing",404);
  if(!manages(actor,item))throw new HikeError("forbidden",403);
  const bookings=await db.hikeBooking.findMany({where:{hikeId:id},include:{tourist:{select:{name:true,email:true}},events:{select:{status:true,createdAt:true},orderBy:{createdAt:"asc"}}},orderBy:{createdAt:"desc"}});
  return {hike:hikeDTO(item),bookings};
});}
export async function PUT(request:Request,{params}:Context){const {id}=await params;return hikeApi(request,(actor,body)=>saveHike(actor,body,id));}
export async function DELETE(request:Request,{params}:Context){const {id}=await params;return hikeApi(request,async(actor,body)=>db.$transaction(async tx=>{
  const hike=await lockHike(tx,id);if(!manages(actor,hike))throw new HikeError("forbidden",403);
  if(body.confirm!==id)throw new HikeError("invalid");
  if(await tx.hikeBooking.count({where:{hikeId:id}}))throw new HikeError("useCancel",409);
  await tx.hike.delete({where:{id}});return {code:"saved"};
}));}
