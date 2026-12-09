import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { ReviewError,reviewInput,canWriteReviews,type ReviewKind } from "./review-shared";
import type { Prisma } from "@/generated/prisma/client";
type Tx=Prisma.TransactionClient;
const names={id:true,slug:true,nameKk:true,nameRu:true,nameEn:true,status:true} as const;
const include={author:{select:{name:true,role:true}},route:{select:names},peak:{select:names}} satisfies Prisma.ReviewInclude;
type Row=Prisma.ReviewGetPayload<{include:typeof include}>;
export function reviewKind(value:string):ReviewKind{if(value!=="routes"&&value!=="peaks")throw new ReviewError("missing",404);return value;}
function targetWhere(kind:ReviewKind,id:string){if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id))throw new ReviewError("missing",404);return kind==="routes"?{routeId:id}:{peakId:id};}
async function target(tx:Tx,kind:ReviewKind,id:string,lock=false){
 targetWhere(kind,id);
 if(lock){if(kind==="routes")await tx.$queryRaw`SELECT id FROM "Route" WHERE id=${id} FOR SHARE`;else await tx.$queryRaw`SELECT id FROM "Peak" WHERE id=${id} FOR SHARE`;}
 const item=kind==="routes"?await tx.route.findUnique({where:{id},select:names}):await tx.peak.findUnique({where:{id},select:names});
 if(item?.status!=="PUBLISHED")throw new ReviewError("missing",404);return item;
}
function publicDTO(r:Row){if(r.purgedAt||r.rating===null||r.comment===null)throw new ReviewError("missing",404);return {id:r.id,authorName:r.author.name,authorIsGuide:r.author.role==="Guide",rating:r.rating,comment:r.comment,publishedAt:r.publishedAt.toISOString(),editedAt:r.editedAt?.toISOString()??null};}
function privateDTO(r:Row,admin=false){const obj=r.route??r.peak!;return {...publicDTO(r),status:r.deletedAt?"DELETED":r.status,moderationStatus:r.status,reason:r.moderationReason,target:{id:obj.id,kind:r.routeId?"routes":"peaks",available:obj.status==="PUBLISHED",...(admin||obj.status==="PUBLISHED"?{nameKk:obj.nameKk,nameRu:obj.nameRu,nameEn:obj.nameEn}:{}),...(obj.status==="PUBLISHED"?{slug:obj.slug}:{})}};}
function pageNumber(params:URLSearchParams){const raw=params.get("page")??"1";if(!/^[1-9]\d{0,6}$/.test(raw))throw new ReviewError("invalid");return Number(raw);}
function pagination(total:number,requested:number){const pages=Math.max(1,Math.ceil(total/10)),page=Math.min(pages,requested);return {page,pages,total};}
export async function publicReviews(kind:ReviewKind,id:string,params:URLSearchParams){
 const requested=pageNumber(params),sort=params.get("sort")??"newest";if(!["newest","highest","lowest"].includes(sort))throw new ReviewError("invalid");
 return db.$transaction(async tx=>{
  await target(tx,kind,id);const where={...targetWhere(kind,id),status:"PUBLISHED" as const,deletedAt:null,purgedAt:null};
  const a=await tx.review.aggregate({where,_avg:{rating:true},_count:true});const page=pagination(a._count,requested);
  const orderBy:Prisma.ReviewOrderByWithRelationInput[]=[...(sort==="newest"?[]:[{rating:sort==="highest"?"desc" as const:"asc" as const}]),{publishedAt:"desc"},{id:"desc"}];
  const items=await tx.review.findMany({where,include,orderBy,skip:(page.page-1)*10,take:10});
  return {...page,summary:{count:a._count,average:a._avg.rating},items:items.map(publicDTO)};
 },{isolationLevel:"RepeatableRead"});
}
export async function ownReviews(authorId:string,params:URLSearchParams){
 const requested=pageNumber(params),kind=params.get("kind"),id=params.get("targetId");
 const where:Prisma.ReviewWhereInput={authorId,purgedAt:null,...(kind&&id?targetWhere(reviewKind(kind),id):{})};
 return db.$transaction(async tx=>{const total=await tx.review.count({where}),page=pagination(total,requested);const rows=await tx.review.findMany({where,include,orderBy:[{publishedAt:"desc"},{id:"desc"}],skip:(page.page-1)*10,take:10});return {...page,items:rows.map(r=>privateDTO(r))};},{isolationLevel:"RepeatableRead"});
}
export async function adminReviews(params:URLSearchParams){
 const requested=pageNumber(params),status=params.get("status")??"ALL",kind=params.get("kind")??"ALL";
 if(!["ALL","PUBLISHED","HIDDEN","DELETED"].includes(status)||!["ALL","routes","peaks"].includes(kind))throw new ReviewError("invalid");
 const where:Prisma.ReviewWhereInput={purgedAt:null,...(status==="DELETED"?{deletedAt:{not:null}}:status==="ALL"?{}:{status:status as "PUBLISHED"|"HIDDEN",deletedAt:null}),...(kind==="routes"?{routeId:{not:null}}:kind==="peaks"?{peakId:{not:null}}:{})};
 return db.$transaction(async tx=>{const page=pagination(await tx.review.count({where}),requested);const rows=await tx.review.findMany({where,include:{...include,moderations:{select:{id:true,status:true,reason:true,createdAt:true},orderBy:[{createdAt:"asc"},{id:"asc"}]}},orderBy:[{publishedAt:"desc"},{id:"desc"}],skip:(page.page-1)*10,take:10});return {...page,items:rows.map(r=>({...privateDTO(r,true),moderations:r.moderations}))};},{isolationLevel:"RepeatableRead"});
}
// Lock the current actor and re-read the role inside the mutation transaction.
async function actor(tx:Tx,id:string,role?:"writer"|"Admin"){
 await tx.$queryRaw`SELECT id FROM "User" WHERE id=${id} FOR UPDATE`;
 const user=await tx.user.findUnique({where:{id},select:{role:true}});if(!user||role==="writer"&&!canWriteReviews(user.role)||role==="Admin"&&user.role!=="Admin")throw new ReviewError("forbidden",403);
}
export async function createReview(authorId:string,kind:ReviewKind,id:string,body:Record<string,unknown>){
 const data=reviewInput(body);return db.$transaction(async tx=>{
  await actor(tx,authorId,"writer");await target(tx,kind,id,true);const where={authorId,...targetWhere(kind,id)};
  const old=await tx.review.findFirst({where});
  if(old?.purgedAt){
   await tx.$queryRaw`SELECT id FROM "Review" WHERE id=${old.id} FOR UPDATE`;
   const guard=await tx.review.findUniqueOrThrow({where:{id:old.id}});if(!guard.purgedAt)throw new ReviewError(guard.deletedAt?"deletedReview":"duplicate",409);
   // A new identity permanently invalidates the old review URL. The restriction
   // and any subsequent moderation events survive; erased content never does.
   return tx.review.update({where:{id:guard.id},data:{...data,id:randomUUID(),purgedAt:null,deletedAt:null,publishedAt:new Date(),createdAt:new Date(),editedAt:null,moderationReason:guard.status==="HIDDEN"?"@retained-restriction":null},select:{id:true}});
  }
  if(old)throw new ReviewError(old.deletedAt?"deletedReview":"duplicate",409);
  return tx.review.create({data:{authorId,...targetWhere(kind,id),...data},select:{id:true}});
 });
}
export async function changeReview(authorId:string,id:string,body:Record<string,unknown>,remove=false){
 return db.$transaction(async tx=>{
  const restore=!remove&&body.action==="restore";
  const purge=!remove&&body.action==="purge";
  await actor(tx,authorId,remove||restore||purge?undefined:"writer");
  const original=await tx.review.findUnique({where:{id}});if(!original||original.authorId!==authorId)throw new ReviewError("missing",404);
  if(original.purgedAt)throw new ReviewError("purged",409);
  if(restore){try{await target(tx,original.routeId?"routes":"peaks",original.routeId??original.peakId!,true);}catch(error){if(error instanceof ReviewError&&error.code==="missing")throw new ReviewError("restoreClosed",409);throw error;}}
  await tx.$queryRaw`SELECT id FROM "Review" WHERE id=${id} FOR UPDATE`;
  const r=await tx.review.findUnique({where:{id}});if(!r||r.authorId!==authorId)throw new ReviewError("missing",404);
  if(r.purgedAt)throw new ReviewError("purged",409);
  if(purge){
   if(body.confirm!==id)throw new ReviewError("confirmation");if(!r.deletedAt)throw new ReviewError("softDeleteFirst",409);
   // Reasons may quote the original text. Erase those as well; retain only the
   // author/target restriction if it is still active.
   await tx.reviewModeration.deleteMany({where:{reviewId:id}});
   if(r.status==="HIDDEN")await tx.review.update({where:{id},data:{rating:null,comment:null,purgedAt:new Date(),editedAt:null,moderationReason:null}});
   else await tx.review.delete({where:{id}});
   return {code:"permanentlyDeleted"};
  }
  if(restore){if(!r.deletedAt)throw new ReviewError("invalidAction",409);await tx.review.update({where:{id},data:{deletedAt:null}});return {code:r.status==="HIDDEN"?"restoredHidden":"restored"};}
  if(remove){if(body.confirm!==id)throw new ReviewError("confirmation");if(!r.deletedAt)await tx.review.update({where:{id},data:{deletedAt:new Date()}});return {code:"deleted"};}
  if(r.deletedAt)throw new ReviewError("missing",404);
  // Own text may be edited privately even while the target is closed. Neither
  // target publication nor HIDDEN moderation status is changed by an edit.
  await tx.review.update({where:{id},data:{...reviewInput(body),editedAt:new Date()}});return {code:"saved"};
 });
}
export async function moderateReview(adminId:string,id:string,body:Record<string,unknown>){
 if(body.action!=="hide"&&body.action!=="restore")throw new ReviewError("invalid");
 const reason=typeof body.reason==="string"?body.reason.trim():"";if(body.action==="hide"&&(!reason||reason.length>1000))throw new ReviewError("reasonInvalid");
 return db.$transaction(async tx=>{await actor(tx,adminId,"Admin");await tx.$queryRaw`SELECT id FROM "Review" WHERE id=${id} FOR UPDATE`;const row=await tx.review.findUnique({where:{id}});if(!row)throw new ReviewError("missing",404);
  const status=body.action==="hide"?"HIDDEN":"PUBLISHED";if(status===row.status||status==="HIDDEN"&&row.deletedAt)throw new ReviewError("invalidAction",409);
  await tx.review.update({where:{id},data:{status,moderationReason:status==="HIDDEN"?reason:null,moderations:{create:{actorId:adminId,status,reason:status==="HIDDEN"?reason:""}}}});return {code:"saved"};
 });
}
export async function withRouteRatings<T extends {id:string}>(items:T[]){
 if(!items.length)return items.map(item=>({...item,reviewSummary:{count:0,average:null as number|null}}));
 const groups=await db.review.groupBy({by:["routeId"],where:{routeId:{in:items.map(i=>i.id)},status:"PUBLISHED",deletedAt:null,purgedAt:null},_avg:{rating:true},_count:true});
 const ratings=new Map(groups.map(g=>[g.routeId,{count:g._count,average:g._avg.rating}]));return items.map(item=>({...item,reviewSummary:ratings.get(item.id)??{count:0,average:null}}));
}
