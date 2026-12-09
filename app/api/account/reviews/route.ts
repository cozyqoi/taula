import { reviewApi } from "@/lib/review-api";
import { ownReviews } from "@/lib/reviews";
export async function GET(request:Request){return reviewApi(request,"user",async actor=>ownReviews(actor!.id,new URL(request.url).searchParams));}
