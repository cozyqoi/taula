import { reviewApi } from "@/lib/review-api";
import { adminReviews } from "@/lib/reviews";
export async function GET(request:Request){return reviewApi(request,"admin",async()=>adminReviews(new URL(request.url).searchParams));}
