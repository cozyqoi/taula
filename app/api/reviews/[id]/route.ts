import { reviewApi } from "@/lib/review-api";
import { changeReview } from "@/lib/reviews";
type Context={params:Promise<{id:string}>};
async function handle(request:Request,{params}:Context){return reviewApi(request,"user",async(actor,body)=>changeReview(actor!.id,(await params).id,body,request.method==="DELETE"));}
export const PATCH=handle,DELETE=handle;
