import type { Photo } from "./catalog-shared";
export const guideLanguages = ["kk", "ru", "en"] as const;
export const guideTextFields = ["description", "experience", "specialization"] as const;
export type GuideTexts = Record<`${typeof guideTextFields[number]}${"Kk"|"Ru"|"En"}`,string>;
export type GuideProfileItem = GuideTexts & {
  userId:string; publicName:string; languages:string[];
  phone:string; whatsapp:string; telegram:string;
  photo:Photo|null; status:"DRAFT"|"PUBLISHED"|"ARCHIVED";
};
export function emptyGuideProfile(userId:string):GuideProfileItem {
  return {userId,publicName:"",descriptionKk:"",descriptionRu:"",descriptionEn:"",
    experienceKk:"",experienceRu:"",experienceEn:"",specializationKk:"",specializationRu:"",specializationEn:"",
    languages:[],phone:"",whatsapp:"",telegram:"",photo:null,status:"DRAFT"};
}
