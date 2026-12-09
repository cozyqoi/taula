import { reviewApi } from "@/lib/review-api";
import { publicReviews,createReview,reviewKind } from "@/lib/reviews";
type Context={params:Promise<{kind:string;targetId:string}>};
export async function GET(request:Request,{params}:Context){return reviewApi(request,"public",async()=>{const {kind,targetId}=await params;return publicReviews(reviewKind(kind),targetId,new URL(request.url).searchParams);});}
export async function POST(request:Request,{params}:Context){return reviewApi(request,"user",async(actor,body)=>{const {kind,targetId}=await params;return createReview(actor!.id,reviewKind(kind),targetId,body);});}
