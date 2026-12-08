import type { Locale } from "@/app/dictionaries";
import type { Photo } from "./catalog-shared";
export const equipmentCategories=["TENTS","SLEEPING","BACKPACKS","CLOTHING","FOOTWEAR","ACCESSORIES","OTHER"] as const;
export type EquipmentItem={id:string;nameKk:string;nameRu:string;nameEn:string;descriptionKk:string;descriptionRu:string;descriptionEn:string;category:string;variant:string;photos:Photo[];dailyPriceKzt:number;quantity:number;status:"DRAFT"|"PUBLISHED"|"ARCHIVED"};
export type Cart={items:{equipmentId:string;quantity:number}[];startsOn:string;returnsOn:string;requestKey:string};
export const settingsFields=["pickupAddress","pickupInstruction","deliveryZone"] as const;
export const suffixes=["Kk","Ru","En"] as const;
export type Settings=Record<`${typeof settingsFields[number]}${typeof suffixes[number]}`,string>&{deliveryEnabled:boolean;deliveryFeeKzt:number|null};
export const emptySettings:Settings={pickupAddressKk:"",pickupAddressRu:"",pickupAddressEn:"",pickupInstructionKk:"",pickupInstructionRu:"",pickupInstructionEn:"",deliveryZoneKk:"",deliveryZoneRu:"",deliveryZoneEn:"",deliveryEnabled:false,deliveryFeeKzt:null};
export function rentalText(item:object,field:string,locale:Locale):string {return (item as Record<string,string>)[field+{kk:"Kk",ru:"Ru",en:"En"}[locale]]??"";}
export function almatyToday(now=new Date()){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Almaty",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);}
export function dateDay(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return NaN;const n=Date.parse(value+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n/86400000:NaN;}
export function rentalDays(start:string,end:string){return dateDay(end)-dateDay(start)+1;}
export function pickupReady(s:Settings){return suffixes.every(l=>s[`pickupAddress${l}`].trim()&&s[`pickupInstruction${l}`].trim());}
export function deliveryReady(s:Settings){return pickupReady(s)&&s.deliveryEnabled&&s.deliveryFeeKzt!==null&&suffixes.every(l=>s[`deliveryZone${l}`].trim());}
export const rentalStatuses=["PENDING","CONFIRMED","ISSUED","RETURNED","REJECTED","CANCELLED_TOURIST","CANCELLED_ADMIN"] as const;
export type RentalStatus=typeof rentalStatuses[number];
export type RentalOrder={id:string;startsOn:string;returnsOn:string;days:number;status:RentalStatus;paymentStatus:string;method:string;recipientName:string;phone:string;address:string;comment:string;desiredTime:string;fulfillment:Settings;deliveryFeeKzt:number;totalKzt:number;createdAt:string;items:{equipmentId:string;nameKk:string;nameRu:string;nameEn:string;variant:string;dailyPriceKzt:number;quantity:number;subtotalKzt:number}[];events:{status:RentalStatus;createdAt:string}[]};
export type Quote={items:(RentalOrder["items"][number]&{available:number})[];days:number;deliveryFeeKzt:number;totalKzt:number;settings:Settings};

// Inclusive calendar intervals: combine events on each day before taking the peak.
// An overdue issued item has no known return date; reserve it until explicitly returned.
export function peakReserved(rows:{startsOn:string;returnsOn:string;status:string;quantity:number}[],start:string,end:string,today=almatyToday()){
  const from=dateDay(start),to=dateDay(end),events=new Map<number,number>();
  for(const row of rows){const a=Math.max(from,dateDay(row.startsOn)),b=Math.min(to,row.status==="ISSUED"&&row.returnsOn<today?Infinity:dateDay(row.returnsOn));
    if(a>b)continue;events.set(a,(events.get(a)??0)+row.quantity);events.set(b+1,(events.get(b+1)??0)-row.quantity);}
  let count=0,peak=0;for(const [,delta] of [...events].sort(([a],[b])=>a-b)){count+=delta;peak=Math.max(peak,count);}return peak;
}
