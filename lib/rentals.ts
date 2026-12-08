import "server-only";
import { db } from "./db";
import { Prisma, type RentalStatus } from "@/generated/prisma/client";
import { HikeError, type Actor } from "./hikes";
import { safeUrl } from "./catalog-validation";
import { almatyToday,dateDay,rentalDays,equipmentCategories,emptySettings,settingsFields,suffixes,pickupReady,deliveryReady,peakReserved,type Settings } from "./rental-shared";
import type { Photo } from "./catalog-shared";
type Tx=Prisma.TransactionClient;
const fail=(code="invalid",status=422):never=>{throw new HikeError(code,status);};
function text(raw:Record<string,unknown>,key:string,max=200,required=false){const value=raw[key]??"";if(typeof value!=="string"||value.length>max||required&&!value.trim())return fail();return value.trim();}
function integer(value:unknown,min=0,max=10000000){if(typeof value!=="number"||!Number.isSafeInteger(value)||value<min||value>max)return fail();return value;}
export async function rentalActor(tx:Tx,actor:Actor,roles:string[]){
  await tx.$queryRaw`SELECT id FROM "User" WHERE id=${actor.id} FOR UPDATE`;
  const user=await tx.user.findUnique({where:{id:actor.id},select:{role:true}});if(!user||!roles.includes(user.role))fail("forbidden",403);
}
async function lockEquipment(tx:Tx,ids:string[]){for(const id of [...new Set(ids)].sort())await tx.$queryRaw`SELECT id FROM "Equipment" WHERE id=${id} FOR UPDATE`;}
export const rentalInclude={items:true,events:{select:{status:true,createdAt:true},orderBy:{createdAt:"asc" as const}}} satisfies Prisma.RentalInclude;
export function rentalDTO(order:Prisma.RentalGetPayload<{include:typeof rentalInclude}>){
  // Explicit allowlist: no tourist account data, idempotency key or actor IDs in responses.
  const {id,startsOn,returnsOn,days,status,paymentStatus,method,recipientName,phone,address,comment,desiredTime,fulfillment,deliveryFeeKzt,totalKzt,createdAt,items,events}=order;
  return {id,startsOn:startsOn.toISOString().slice(0,10),returnsOn:returnsOn.toISOString().slice(0,10),days,status,paymentStatus,method,recipientName,phone,address,comment,desiredTime,fulfillment,deliveryFeeKzt,totalKzt,createdAt:createdAt.toISOString(),items:items.map(({equipmentId,nameKk,nameRu,nameEn,variant,dailyPriceKzt,quantity,subtotalKzt})=>({equipmentId,nameKk,nameRu,nameEn,variant,dailyPriceKzt,quantity,subtotalKzt})),events:events.map(e=>({...e,createdAt:e.createdAt.toISOString()}))};
}
export async function getRentalSettings(tx:Tx=db):Promise<Settings>{const s=await tx.rentalSettings.findUnique({where:{id:"main"}});if(!s)return {...emptySettings};const {deliveryEnabled,deliveryFeeKzt}=s;const out={deliveryEnabled,deliveryFeeKzt} as Settings;for(const f of settingsFields)for(const l of suffixes)out[`${f}${l}`]=s[`${f}${l}`];return out;}
export async function saveRentalSettings(actor:Actor,raw:Record<string,unknown>){return db.$transaction(async tx=>{
  await rentalActor(tx,actor,["Admin"]);const s={...emptySettings};for(const f of settingsFields)for(const l of suffixes)s[`${f}${l}`]=text(raw,`${f}${l}`,4000);
  if(typeof raw.deliveryEnabled!=="boolean")fail();s.deliveryEnabled=raw.deliveryEnabled as boolean;s.deliveryFeeKzt=raw.deliveryFeeKzt===null?null:integer(raw.deliveryFeeKzt);
  await tx.rentalSettings.upsert({where:{id:"main"},create:{id:"main",...s},update:s});return s;
});}
async function reservations(tx:Tx,id:string,exclude?:string){const rows=await tx.rentalItem.findMany({where:{equipmentId:id,rental:{status:{in:["CONFIRMED","ISSUED"]},...(exclude?{id:{not:exclude}}:{})}},select:{quantity:true,rental:{select:{startsOn:true,returnsOn:true,status:true}}}});return rows.map(r=>({quantity:r.quantity,startsOn:r.rental.startsOn.toISOString().slice(0,10),returnsOn:r.rental.returnsOn.toISOString().slice(0,10),status:r.rental.status}));}
export async function saveEquipment(actor:Actor,raw:Record<string,unknown>,id?:string){return db.$transaction(async tx=>{
  await rentalActor(tx,actor,["Admin"]);if(id)await lockEquipment(tx,[id]);
  const translations={} as Record<`${"name"|"description"}${"Kk"|"Ru"|"En"}`,string>;
  for(const f of ["name","description"] as const)for(const l of suffixes)translations[`${f}${l}`]=text(raw,`${f}${l}`,f==="name"?200:20000,true);
  const category=text(raw,"category"),status=text(raw,"status");if(!equipmentCategories.includes(category as typeof equipmentCategories[number])||!["DRAFT","PUBLISHED","ARCHIVED"].includes(status))fail();
  const quantity=integer(raw.quantity,0,100000),dailyPriceKzt=integer(raw.dailyPriceKzt,1),variant=text(raw,"variant");
  if(!Array.isArray(raw.photos)||raw.photos.length>10)fail();const photos:Photo[]=[];
  for(const p of raw.photos as Record<string,unknown>[]){if(!p||typeof p!=="object")fail();const assetId=text(p,"assetId",128,true);if(!await tx.uploadAsset.findFirst({where:{id:assetId,kind:"PHOTO"},select:{id:true}}))fail("invalidPhoto");
    const origin=p.origin;if(origin!=="OWN"&&origin!=="EXTERNAL")fail("invalidPhoto");
    const source=text(p,"source",2048),attribution=text(p,"attribution",500),license=text(p,"license"),licenseUrl=text(p,"licenseUrl",2048);
    if([source,licenseUrl].some(v=>v&&!safeUrl(v))||origin==="EXTERNAL"&&(!source||!attribution||!license))fail("photoCredits");
    photos.push({assetId,url:`/api/files/${assetId}`,origin:origin as "OWN"|"EXTERNAL",source,attribution,license,licenseUrl});}
  if(status==="PUBLISHED"&&!photos.length)fail("equipmentPublication");
  if(id&&quantity<peakReserved(await reservations(tx,id),almatyToday(),"9999-12-31"))fail("stockConflict",409);
  const data={...translations,category,status:status as "DRAFT"|"PUBLISHED"|"ARCHIVED",variant,quantity,dailyPriceKzt,photos:photos as Prisma.InputJsonValue};
  return id?tx.equipment.update({where:{id},data}):tx.equipment.create({data});
});}
export async function deleteEquipment(actor:Actor,id:string){return db.$transaction(async tx=>{await rentalActor(tx,actor,["Admin"]);await lockEquipment(tx,[id]);if(await tx.rentalItem.count({where:{equipmentId:id}}))fail("hasHistory",409);await tx.equipment.delete({where:{id}});return {ok:true};});}
export function equipmentWhere(p:URLSearchParams):Prisma.EquipmentWhereInput{
  const q=(p.get("q")??"").trim().slice(0,200),category=p.get("category");
  const price:Prisma.IntFilter={};for(const [key,op] of [["min","gte"],["max","lte"]] as const){const v=p.get(key);if(v&&/^\d{1,8}$/.test(v))price[op]=Number(v);}
  return {status:"PUBLISHED",...(q?{OR:suffixes.map(l=>({[`name${l}`]:{contains:q,mode:"insensitive"}}))}:{}),...(category?{category}:{}),...(Object.keys(price).length?{dailyPriceKzt:price}:{})};
}
function cartInput(raw:Record<string,unknown>){
  const startsOn=text(raw,"startsOn",10,true),returnsOn=text(raw,"returnsOn",10,true),days=rentalDays(startsOn,returnsOn);
  if(!Number.isFinite(days)||days<1||days>366||startsOn<almatyToday()||dateDay(returnsOn)>dateDay("9998-12-31"))fail("dates");
  if(!Array.isArray(raw.items)||!raw.items.length||raw.items.length>50)fail("emptyCart");
  const items=(raw.items as Record<string,unknown>[]).map(i=>{if(!i||typeof i!=="object")return fail();return {equipmentId:text(i,"equipmentId",128,true),quantity:integer(i.quantity,1,100000)};});
  if(new Set(items.map(i=>i.equipmentId)).size!==items.length)fail();return {startsOn,returnsOn,days,items};
}
async function quoteIn(tx:Tx,raw:Record<string,unknown>,lock=false){
  const cart=cartInput(raw);if(lock)await lockEquipment(tx,cart.items.map(i=>i.equipmentId));
  const settings=await getRentalSettings(tx),method=text(raw,"method");
  if(method!=="PICKUP"&&method!=="DELIVERY")fail();if(method==="PICKUP"?!pickupReady(settings):!deliveryReady(settings))fail("methodUnavailable",409);
  const items=[];let totalKzt=method==="DELIVERY"?settings.deliveryFeeKzt!:0;
  for(const i of cart.items){const e=await tx.equipment.findUnique({where:{id:i.equipmentId}});if(!e||e.status!=="PUBLISHED")return fail("equipmentUnavailable",409);
    const available=Math.max(0,e.quantity-peakReserved(await reservations(tx,e.id),cart.startsOn,cart.returnsOn));
    const subtotalKzt=e.dailyPriceKzt*i.quantity*cart.days;totalKzt+=subtotalKzt;
    items.push({equipmentId:e.id,nameKk:e.nameKk,nameRu:e.nameRu,nameEn:e.nameEn,variant:e.variant,dailyPriceKzt:e.dailyPriceKzt,quantity:i.quantity,subtotalKzt,available});}
  if(!Number.isSafeInteger(totalKzt)||totalKzt>2000000000)fail("totalLimit");
  return {...cart,items,settings,method:method as "PICKUP"|"DELIVERY",deliveryFeeKzt:method==="DELIVERY"?settings.deliveryFeeKzt!:0,totalKzt};
}
export async function rentalQuote(raw:Record<string,unknown>){return db.$transaction(tx=>quoteIn(tx,raw));}
export async function createRental(actor:Actor,raw:Record<string,unknown>){return db.$transaction(async tx=>{
  await rentalActor(tx,actor,["Tourist"]);const requestKey=text(raw,"requestKey",80,true);if(!/^[a-zA-Z0-9_-]{16,80}$/.test(requestKey))fail();
  const previous=await tx.rental.findUnique({where:{touristId_requestKey:{touristId:actor.id,requestKey}},include:rentalInclude});if(previous)return rentalDTO(previous);
  // Settings are read once for this order. All catalogue reads and snapshots share the inventory locks.
  const quote=await quoteIn(tx,raw,true);
  if(raw.expectedTotalKzt!==quote.totalKzt)fail("priceChanged",409);
  if(quote.items.some(i=>i.quantity>i.available))fail("stockConflict",409);
  const recipientName=text(raw,"recipientName",200,true),phone=text(raw,"phone",40,true).replace(/[ ()-]/g,"");if(!/^\+[1-9]\d{6,14}$/.test(phone))fail("phone");
  const address=quote.method==="DELIVERY"?text(raw,"address",2000,true):"",comment=text(raw,"comment",2000),desiredTime=quote.method==="DELIVERY"?text(raw,"desiredTime",200,true):"";
  const order=await tx.rental.create({data:{touristId:actor.id,requestKey,startsOn:new Date(quote.startsOn+"T00:00:00Z"),returnsOn:new Date(quote.returnsOn+"T00:00:00Z"),days:quote.days,method:quote.method,recipientName,phone,address,comment,desiredTime,fulfillment:quote.settings as Prisma.InputJsonValue,deliveryFeeKzt:quote.deliveryFeeKzt,totalKzt:quote.totalKzt,
    items:{create:quote.items.map(({available,...i})=>{void available;return i;})},events:{create:{status:"PENDING",actorId:actor.id}}},include:rentalInclude});return rentalDTO(order);
});}
export async function listRentals(actor:Actor,id?:string){
  if(actor.role!=="Admin"&&actor.role!=="Tourist")fail("forbidden",403);
  const where={...(actor.role==="Admin"?{}:{touristId:actor.id}),...(id?{id}:{})};
  const rows=await db.rental.findMany({where,include:rentalInclude,orderBy:{createdAt:"desc"}});if(id&&!rows.length)fail("missing",404);return rows.map(rentalDTO);
}
export async function transitionRental(actor:Actor,id:string,raw:Record<string,unknown>){return db.$transaction(async tx=>{
  await rentalActor(tx,actor,["Tourist","Admin"]);const currentRole=(await tx.user.findUniqueOrThrow({where:{id:actor.id},select:{role:true}})).role;
  await tx.$queryRaw`SELECT id FROM "Rental" WHERE id=${id} FOR UPDATE`;
  const order=await tx.rental.findUnique({where:{id},include:rentalInclude});if(!order||currentRole!=="Admin"&&order.touristId!==actor.id)return fail("missing",404);
  const next=text(raw,"status") as RentalStatus,today=almatyToday(),start=order.startsOn.toISOString().slice(0,10);
  const allowed:Partial<Record<RentalStatus,RentalStatus[]>>=currentRole==="Admin"?{PENDING:["CONFIRMED","REJECTED","CANCELLED_ADMIN"],CONFIRMED:["ISSUED","CANCELLED_ADMIN"],ISSUED:["RETURNED"]}:{PENDING:["CANCELLED_TOURIST"],CONFIRMED:["CANCELLED_TOURIST"]};
  if(!allowed[order.status]?.includes(next)||currentRole!=="Admin"&&start<=today)fail("transition",409);
  if(next==="ISSUED"&&start>today)fail("notStarted",409);
  await lockEquipment(tx,order.items.map(i=>i.equipmentId));
  if(next==="CONFIRMED"||next==="ISSUED"){
    if(next==="CONFIRMED"&&start<today)fail("dates");
    for(const i of order.items){const e=await tx.equipment.findUniqueOrThrow({where:{id:i.equipmentId}});if(next==="CONFIRMED"&&e.status!=="PUBLISHED")fail("equipmentUnavailable",409);
      const end=next==="ISSUED"&&order.returnsOn.toISOString().slice(0,10)<today?"9999-12-31":order.returnsOn.toISOString().slice(0,10);
      if(i.quantity+peakReserved(await reservations(tx,i.equipmentId,id),start,end)>e.quantity)fail("stockConflict",409);}
  }
  return rentalDTO(await tx.rental.update({where:{id},data:{status:next,events:{create:{status:next,actorId:actor.id}}},include:rentalInclude}));
});}
