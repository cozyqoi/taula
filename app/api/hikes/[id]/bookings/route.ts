import { hikeApi } from "@/lib/hike-api";
import { changeBooking } from "@/lib/hikes";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  return hikeApi(request,(actor,body)=>changeBooking(actor,id,String(body.action),typeof body.bookingId==="string"?body.bookingId:undefined));
}
