import { rentalApi } from "@/lib/rental-api";
import { rentalQuote } from "@/lib/rentals";
export async function POST(r:Request){return rentalApi(r,(_a,b)=>rentalQuote(b),[]);}
