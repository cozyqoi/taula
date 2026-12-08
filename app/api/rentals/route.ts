import { rentalApi } from "@/lib/rental-api";
import { listRentals,createRental } from "@/lib/rentals";
export async function GET(r:Request){return rentalApi(r,a=>listRentals(a));}
export async function POST(r:Request){return rentalApi(r,(a,b)=>createRental(a,b),["Tourist"]);}
