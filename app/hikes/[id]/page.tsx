import { Suspense } from "react";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { hikeDTO,hikeInclude,manages } from "@/lib/hikes";
import { HikeDetail } from "@/app/components/hikes-view";
import { CatalogState } from "@/app/components/catalog-view";
async function Hike({params}:{params:Promise<{id:string}>}){
  const actor=await currentUser(),{id}=await params;
  const item=await db.hike.findUnique({where:{id},include:{...hikeInclude,route:{select:{...hikeInclude.route.select,status:true}}}});
  if(!item)notFound();
  if(!(actor&&manages(actor,item))&&(item.status==="DRAFT"||item.route.status!=="PUBLISHED"))notFound();
  const own=actor?.role==="Tourist"?await db.hikeBooking.findUnique({where:{hikeId_touristId:{hikeId:id,touristId:actor.id}},include:{events:{select:{status:true,createdAt:true}}}}):null;
  return <HikeDetail hike={JSON.parse(JSON.stringify(hikeDTO(item)))} role={actor?.role} booking={own?JSON.parse(JSON.stringify(own)):null}/>;
}
export default function Page(props:Parameters<typeof Hike>[0]){return <Suspense fallback={<CatalogState/>}><Hike {...props}/></Suspense>;}
