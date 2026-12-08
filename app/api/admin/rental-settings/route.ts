import { rentalApi } from "@/lib/rental-api";
import { getRentalSettings,saveRentalSettings } from "@/lib/rentals";
export async function GET(r:Request){return rentalApi(r,()=>getRentalSettings(),["Admin"]);}
export async function PUT(r:Request){return rentalApi(r,(a,b)=>saveRentalSettings(a,b),["Admin"]);}
