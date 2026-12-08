import "server-only";
import { db } from "./db";
import { activeBookingStatuses, hikeStatuses, suffixes, textFields, type HikeTexts } from "./hike-shared";
import type { Prisma, Role } from "@/generated/prisma/client";
export type Actor={id:string;role:Role};
export class HikeError extends Error {
  constructor(public code:string,public status=422){super(code);}
}
export const hikeInclude={guide:{select:{id:true,name:true,role:true,guideProfile:{select:{publicName:true,status:true}}}},route:{select:{id:true,slug:true,nameKk:true,nameRu:true,nameEn:true,photos:true}},bookings:{select:{id:true},take:1},_count:{select:{bookings:{where:{status:{in:[...activeBookingStatuses]}}}}}} satisfies Prisma.HikeInclude;
export const upcomingWhere={status:"PUBLISHED",startsAt:{gt:new Date()},route:{status:"PUBLISHED"},guide:{role:"Guide"}} satisfies Prisma.HikeWhereInput;
export function upcoming(routeId?:string):Prisma.HikeWhereInput {
  return {...upcomingWhere,startsAt:{gt:new Date()},...(routeId?{routeId}:{})};
}
export function hikeDTO(hike:Prisma.HikeGetPayload<{include:typeof hikeInclude}>) {
  const {_count,bookings,guide,...rest}=hike;
  const profile=guide.role==="Guide"&&guide.guideProfile?.status==="PUBLISHED"?guide.guideProfile:null;
  return {...rest,guide:{id:guide.id,name:profile?.publicName||guide.name,profileHref:profile?`/guides/${guide.id}`:null},termsLocked:bookings.length>0,remaining:Math.max(0,hike.capacity-_count.bookings)};
}
export function manages(actor:Actor,hike:{guideId:string}) {
  return actor.role==="Admin" || actor.role==="Guide"&&hike.guideId===actor.id;
}
export async function lockHike(tx:Prisma.TransactionClient,id:string) {
  await tx.$queryRaw`SELECT id FROM "Hike" WHERE id = ${id} FOR UPDATE`;
  const hike=await tx.hike.findUnique({where:{id}});
  if(!hike)throw new HikeError("missing",404);
  return hike;
}
export function validateHike(raw:Record<string,unknown>) {
  const texts={} as HikeTexts;
  for(const field of textFields)for(const suffix of suffixes){
    const key=`${field}${suffix}` as keyof HikeTexts;
    if(typeof raw[key]!=="string"||!raw[key].trim()||raw[key].length>(field==="name"?180:10000))throw new HikeError("invalid");
    texts[key]=raw[key].trim();
  }
  if(typeof raw.routeId!=="string"||raw.routeId.length>128)throw new HikeError("invalid");
  if(typeof raw.startsAt!=="string"||!/(Z|[+-]\d{2}:\d{2})$/.test(raw.startsAt))throw new HikeError("invalid");
  const startsAt=new Date(raw.startsAt);
  if(!Number.isFinite(startsAt.getTime()))throw new HikeError("invalid");
  if(!Number.isInteger(raw.priceKzt)||Number(raw.priceKzt)<=0||Number(raw.priceKzt)>2147483647||!Number.isInteger(raw.capacity)||Number(raw.capacity)<=0||Number(raw.capacity)>100000)throw new HikeError("positive");
  if(!hikeStatuses.includes(raw.status as typeof hikeStatuses[number]))throw new HikeError("invalid");
  return {...texts,routeId:raw.routeId,startsAt,priceKzt:Number(raw.priceKzt),capacity:Number(raw.capacity),status:raw.status as typeof hikeStatuses[number]};
}
export async function saveHike(actor:Actor,raw:Record<string,unknown>,id?:string) {
  if(id ? !["Guide","Admin"].includes(actor.role) : actor.role!=="Guide")throw new HikeError("forbidden",403);
  const data=validateHike(raw);
  return db.$transaction(async tx=>{
    // Use the same user-before-hike lock order as role changes. A request started
    // by a guide before demotion must not create or republish a hike afterwards.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${actor.id} FOR UPDATE`;
    const current=await tx.user.findUnique({where:{id:actor.id},select:{role:true}});
    if(!current || current.role!==actor.role)throw new HikeError("forbidden",403);
    const old=id?await lockHike(tx,id):null;
    if(old&&!manages(actor,old))throw new HikeError("forbidden",403);
    if(data.status==="PUBLISHED"&&old&&!await tx.user.findFirst({where:{id:old.guideId,role:"Guide"}}))throw new HikeError("forbidden",403);
    if(old&&(old.status==="CANCELLED"||old.status==="COMPLETED")&&data.status!==old.status)throw new HikeError("closed",409);
    if(!old&&!["DRAFT","PUBLISHED"].includes(data.status))throw new HikeError("invalid");
    if(data.status==="COMPLETED"&&data.startsAt>new Date())throw new HikeError("future",409);
    if(data.status==="PUBLISHED"&&data.startsAt<=new Date())throw new HikeError("past",409);
    const route=await tx.route.findFirst({where:{id:data.routeId,status:"PUBLISHED"}});
    // Existing hikes can still be cancelled if their route has been archived.
    if(!route&&!(old&&old.routeId===data.routeId&&data.status!=="PUBLISHED"))throw new HikeError("routeMissing",409);
    if(old){
      const occupied=await tx.hikeBooking.count({where:{hikeId:id,status:{in:[...activeBookingStatuses]}}});
      const hasHistory=await tx.hikeBooking.count({where:{hikeId:id}})>0;
      if(data.capacity<occupied)throw new HikeError("capacityLow",409);
      if(hasHistory&&(old.routeId!==data.routeId||old.startsAt.getTime()!==data.startsAt.getTime()||old.priceKzt!==data.priceKzt||suffixes.some(s=>old[`meeting${s}`]!==data[`meeting${s}`])))throw new HikeError("locked",409);
      if(data.status==="DRAFT"&&hasHistory)throw new HikeError("useCancel",409);
      if(data.status==="CANCELLED"&&old.status!=="CANCELLED"){
        const bookings=await tx.hikeBooking.findMany({where:{hikeId:id,status:{in:[...activeBookingStatuses]}}});
        for(const b of bookings)await tx.hikeBooking.update({where:{id:b.id},data:{status:"CANCELLED_HIKE",events:{create:{status:"CANCELLED_HIKE",actorId:actor.id}}}});
      }
    }
    return id?tx.hike.update({where:{id},data}):tx.hike.create({data:{...data,guideId:actor.id}});
  });
}
export async function changeBooking(actor:Actor,hikeId:string,action:string,bookingId?:string) {
  return db.$transaction(async tx=>{
    const hike=await lockHike(tx,hikeId);
    if(action==="join"){
      if(actor.role!=="Tourist")throw new HikeError("forbidden",403);
      if(hike.status!=="PUBLISHED"||hike.startsAt<=new Date()||!await tx.route.findFirst({where:{id:hike.routeId,status:"PUBLISHED"}})||!await tx.user.findFirst({where:{id:hike.guideId,role:"Guide"}}))throw new HikeError("closed",409);
      const existing=await tx.hikeBooking.findUnique({where:{hikeId_touristId:{hikeId,touristId:actor.id}}});
      if(existing&&activeBookingStatuses.includes(existing.status as typeof activeBookingStatuses[number]))return existing;
      if(existing?.status==="REJECTED")throw new HikeError("rejected",409);
      if(await tx.hikeBooking.count({where:{hikeId,status:{in:[...activeBookingStatuses]}}})>=hike.capacity)throw new HikeError("full",409);
      const data={status:"PENDING" as const,priceKzt:hike.priceKzt,events:{create:{status:"PENDING" as const,actorId:actor.id}}};
      return existing?tx.hikeBooking.update({where:{id:existing.id},data}):tx.hikeBooking.create({data:{...data,hikeId,touristId:actor.id}});
    }
    const booking=await tx.hikeBooking.findFirst({where:{id:bookingId??"",hikeId}});
    if(!booking)throw new HikeError("missing",404);
    if(action==="cancel"){
      if(actor.role!=="Tourist"||booking.touristId!==actor.id)throw new HikeError("forbidden",403);
      if(hike.startsAt<=new Date()||hike.status!=="PUBLISHED")throw new HikeError("closed",409);
      if(!activeBookingStatuses.includes(booking.status as typeof activeBookingStatuses[number]))return booking;
      return tx.hikeBooking.update({where:{id:booking.id},data:{status:"CANCELLED_TOURIST",events:{create:{status:"CANCELLED_TOURIST",actorId:actor.id}}}});
    }
    if(!manages(actor,hike))throw new HikeError("forbidden",403);
    if(!["confirm","reject"].includes(action))throw new HikeError("invalid");
    if(booking.status!=="PENDING"||hike.status!=="PUBLISHED"||hike.startsAt<=new Date())throw new HikeError("closed",409);
    const status=action==="confirm"?"CONFIRMED":"REJECTED";
    return tx.hikeBooking.update({where:{id:booking.id},data:{status,events:{create:{status,actorId:actor.id}}}});
  });
}
