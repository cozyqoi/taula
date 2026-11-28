import type { Locale } from "@/app/dictionaries";
export const statuses = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const difficulties = ["EASY", "MODERATE", "HARD"] as const;
export const routeTypes = ["ONE_WAY", "OUT_AND_BACK", "LOOP"] as const;
export type Kind = "peaks" | "routes";
export type Photo = {url:string; source:string; attribution:string; license:string; licenseUrl:string};
export type CatalogItem = {
  id:string; slug:string; status:typeof statuses[number];
  nameKk:string; nameRu:string; nameEn:string;
  descriptionKk:string; descriptionRu:string; descriptionEn:string;
  districtKk:string; districtRu:string; districtEn:string;
  photos:unknown; informationSource:string|null; createdAt:string; updatedAt:string;
  elevationM?:number|null; latitude?:number|null; longitude?:number|null;
  peakId?:string|null; peak?:CatalogItem|null;
  difficulty?:typeof difficulties[number]|null; routeType?:typeof routeTypes[number]|null;
  difficultyScaleKk?:string|null; difficultyScaleRu?:string|null; difficultyScaleEn?:string|null;
  seasonKk?:string|null; seasonRu?:string|null; seasonEn?:string|null;
  startLatitude?:number|null; startLongitude?:number|null; finishLatitude?:number|null; finishLongitude?:number|null;
  distanceKm?:number|null; elevationGainM?:number|null; durationHours?:number|null;
};
export function translated(item:CatalogItem, field:"name"|"description"|"district"|"season"|"difficultyScale", locale:Locale) {
  return item[`${field}${{kk:"Kk",ru:"Ru",en:"En"}[locale]}` as keyof CatalogItem] as string | null | undefined;
}
export function photosOf(item:CatalogItem):Photo[] { return Array.isArray(item.photos) ? item.photos as Photo[] : []; }
