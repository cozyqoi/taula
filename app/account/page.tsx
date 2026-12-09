import { TouristActivity } from "../components/hikes-view";
import { db } from "@/lib/db";
import { hikeDTO,hikeInclude } from "@/lib/hikes";
import { requireUser } from "@/lib/access";
import { AccountView } from "../components/account-view";
export default async function Account({searchParams}:{searchParams:Promise<{notice?:string}>}) {
const user=await requireUser(), {notice}=await searchParams;
const bookings=user.role==="Tourist"?await db.hikeBooking.findMany({where:{touristId:user.id},include:{hike:{include:hikeInclude},events:{select:{status:true,createdAt:true},orderBy:{createdAt:"asc"}}},orderBy:{createdAt:"desc"}}):[];
const completions=user.role==="Tourist"?await db.routeCompletion.findMany({where:{touristId:user.id},include:{route:{select:{id:true,slug:true,nameKk:true,nameRu:true,nameEn:true,photos:true}}},orderBy:{completedOn:"desc"}}):[];
return <AccountView hasLegacyReviews={user.role==="Admin"&&await db.review.count({where:{authorId:user.id,purgedAt:null}})>0} user={{...user,createdAt:user.createdAt.toISOString()}} notice={notice}>{user.role==="Tourist"&&<TouristActivity bookings={JSON.parse(JSON.stringify(bookings.map(b=>({...b,hike:hikeDTO(b.hike)}))))} completions={JSON.parse(JSON.stringify(completions))}/>}</AccountView>;
}
