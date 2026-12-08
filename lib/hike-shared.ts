import type { Locale } from "@/app/dictionaries";
export const activeBookingStatuses = ["PENDING", "CONFIRMED"] as const;
export const hikeStatuses = ["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"] as const;
export const textFields = ["name", "description", "meeting", "included", "bring"] as const;
export const suffixes = ["Kk", "Ru", "En"] as const;
export type HikeTexts = Record<`${typeof textFields[number]}${typeof suffixes[number]}`, string>;
export type HikeItem = HikeTexts & {
  id:string; routeId:string; guideId:string; startsAt:string; priceKzt:number; capacity:number;
  status:typeof hikeStatuses[number]; remaining:number; termsLocked:boolean;
  guide:{id:string;name:string;profileHref?:string|null};
  route:{id:string;slug:string;nameKk:string;nameRu:string;nameEn:string;photos:unknown};
};
export type BookingItem = {id:string;status:string;priceKzt:number;paymentStatus:string;hike:HikeItem;tourist?:{name:string;email:string};events:{status:string;createdAt:string}[]};
export type CompletionItem = {id:string;completedOn:string;route:HikeItem["route"]};
export function hikeText(item:object,field:string,locale:Locale):string {
  return (item as Record<string,string>)[field+({kk:"Kk",ru:"Ru",en:"En"}[locale])] ?? "";
}
export function almatyDay(date=new Date()) {
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Almaty",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
}
export function hikeDate(value:string,locale:Locale) {
  return new Intl.DateTimeFormat(locale,{timeZone:"Asia/Almaty",dateStyle:"long",timeStyle:"short"}).format(new Date(value))+" · Asia/Almaty (UTC+05:00)";
}
export function almatyInput(value:string) {
  const d=new Date(new Date(value).getTime()+5*3600000);
  return d.toISOString().slice(0,16);
}
