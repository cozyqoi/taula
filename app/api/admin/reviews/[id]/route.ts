import { reviewApi } from "@/lib/review-api";
import { moderateReview } from "@/lib/reviews";
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){return reviewApi(request,"admin",async(actor,body)=>moderateReview(actor!.id,(await params).id,body));}
