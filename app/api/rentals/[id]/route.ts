import { rentalApi } from "@/lib/rental-api";
import { listRentals,transitionRental } from "@/lib/rentals";
type Context={params:Promise<{id:string}>};
export async function GET(r:Request,c:Context){const {id}=await c.params;return rentalApi(r,async a=>(await listRentals(a,id))[0]);}
export async function PATCH(r:Request,c:Context){const {id}=await c.params;return rentalApi(r,(a,b)=>transitionRental(a,id,b));}
