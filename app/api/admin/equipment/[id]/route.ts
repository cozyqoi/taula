import { rentalApi } from "@/lib/rental-api";
import { saveEquipment,deleteEquipment } from "@/lib/rentals";
type Context={params:Promise<{id:string}>};
export async function PUT(r:Request,c:Context){const {id}=await c.params;return rentalApi(r,(a,b)=>saveEquipment(a,b,id),["Admin"]);}
export async function DELETE(r:Request,c:Context){const {id}=await c.params;return rentalApi(r,a=>deleteEquipment(a,id),["Admin"]);}
