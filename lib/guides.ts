import "server-only";
import { db } from "./db";
import { safeUrl } from "./catalog-validation";
import { HikeError, type Actor } from "./hikes";
import { guideLanguages, guideTextFields } from "./guide-shared";
import { Prisma } from "@/generated/prisma/client";
import type { Photo } from "./catalog-shared";

// Only explicitly public fields. Never include the account email or authentication data.
export const guideSelect = {
  userId:true,publicName:true,descriptionKk:true,descriptionRu:true,descriptionEn:true,
  experienceKk:true,experienceRu:true,experienceEn:true,
  specializationKk:true,specializationRu:true,specializationEn:true,
  languages:true,phone:true,whatsapp:true,telegram:true,photo:true,status:true,
} satisfies Prisma.GuideProfileSelect;
export const publishedGuide = {status:"PUBLISHED",user:{role:"Guide"}} satisfies Prisma.GuideProfileWhereInput;
export function guideWhere(params:URLSearchParams):Prisma.GuideProfileWhereInput {
  const q=(params.get("q")??"").trim().slice(0,180),language=params.get("language");
  return {...publishedGuide,...(q?{publicName:{contains:q,mode:"insensitive"}}:{}),
    ...(language&&guideLanguages.includes(language as typeof guideLanguages[number])?{languages:{has:language}}:{})};
}
export async function authorizeGuideProfile(actor:Actor,userId:string) {
  if(actor.role!=="Admin"&&!(actor.role==="Guide"&&actor.id===userId))throw new HikeError("forbidden",403);
  const user=await db.user.findUnique({where:{id:userId},select:{id:true,role:true}});
  if(!user)throw new HikeError("missing",404);
  return user;
}
function text(raw:Record<string,unknown>,key:string,max:number) {
  if(raw[key]===undefined||raw[key]===null)return "";
  if(typeof raw[key]!=="string"||raw[key].length>max)throw new HikeError("invalid");
  return raw[key].trim();
}
export async function saveGuideProfile(actor:Actor,userId:string,raw:Record<string,unknown>) {
  const target=await authorizeGuideProfile(actor,userId);
  if(raw.status!=="DRAFT"&&raw.status!=="PUBLISHED")throw new HikeError("invalid");
  if(raw.status==="PUBLISHED"&&target.role!=="Guide")throw new HikeError("guideRole",409);
  const publicName=text(raw,"publicName",180);
  const texts={} as Record<`${typeof guideTextFields[number]}${"Kk"|"Ru"|"En"}`,string>;
  for(const field of guideTextFields)for(const suffix of ["Kk","Ru","En"] as const)texts[`${field}${suffix}`]=text(raw,field+suffix,10000);
  if(!Array.isArray(raw.languages)||raw.languages.length>guideLanguages.length||raw.languages.some(v=>!guideLanguages.includes(v)))throw new HikeError("invalid");
  const languages=[...new Set<string>(raw.languages)];
  const phone=text(raw,"phone",40).replace(/[ ()-]/g,""),whatsapp=text(raw,"whatsapp",40).replace(/[ ()-]/g,""),telegram=text(raw,"telegram",40).replace(/^@/,"");
  if([phone,whatsapp].some(v=>v&&!/^\+[1-9]\d{6,14}$/.test(v))||telegram&&!/^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(telegram))throw new HikeError("contacts");
  if((phone||whatsapp||telegram)&&raw.contactsPublic!==true)throw new HikeError("contactsConsent");
  let photo:Photo|null=null;
  if(raw.photo!==null&&raw.photo!==undefined){
    if(typeof raw.photo!=="object"||Array.isArray(raw.photo))throw new HikeError("invalidPhoto");
    const p=raw.photo as Record<string,unknown>,assetId=text(p,"assetId",128);
    if(!assetId||!await db.uploadAsset.findFirst({where:{id:assetId,kind:"PHOTO",OR:[{uploadedById:{in:actor.role==="Admin"?[actor.id,userId]:[actor.id]}},{guideProfiles:{some:{userId}}}]}}))throw new HikeError("invalidPhoto");
    if(p.origin!=="OWN"&&p.origin!=="EXTERNAL")throw new HikeError("invalidPhoto");
    const source=text(p,"source",2048),attribution=text(p,"attribution",500),license=text(p,"license",200),licenseUrl=text(p,"licenseUrl",2048);
    if([source,licenseUrl].some(v=>v&&!safeUrl(v))||p.origin==="EXTERNAL"&&(!source||!attribution||!license))throw new HikeError("photoCredits");
    photo={url:`/api/files/${assetId}`,assetId,origin:p.origin,source,attribution,license,licenseUrl};
  }
  if(raw.status==="PUBLISHED"&&(!publicName||!photo||!languages.length||[texts.descriptionKk,texts.descriptionRu,texts.descriptionEn].some(v=>!v)))throw new HikeError("profilePublication");
  // Role is checked again inside the transaction; public reads also always check the current role.
  return db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user=await tx.user.findUniqueOrThrow({where:{id:userId},select:{role:true}});
    if(actor.role!=="Admin"&&user.role!=="Guide")throw new HikeError("forbidden",403);
    // A save queued in another open editor must never undo profile removal.
    if((await tx.guideProfile.findUnique({where:{userId},select:{status:true}}))?.status==="ARCHIVED")throw new HikeError("profileArchived",409);
    if(raw.status==="PUBLISHED"&&user.role!=="Guide")throw new HikeError("guideRole",409);
    const data={publicName,...texts,languages,phone,whatsapp,telegram,photoAssetId:photo?.assetId??null,
      photo:photo?(photo as Prisma.InputJsonValue):Prisma.DbNull,status:raw.status as "DRAFT"|"PUBLISHED"};
    return tx.guideProfile.upsert({where:{userId},create:{userId,...data},update:data,select:guideSelect});
  });
}
