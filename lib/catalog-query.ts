import type { Prisma } from "@/generated/prisma/client";
import { difficulties, routeTypes } from "./catalog-shared";
export function publicRouteWhere(params:URLSearchParams):Prisma.RouteWhereInput {
  const q=(params.get("q")??"").trim().slice(0,200);
  const difficulty=params.get("difficulty"),routeType=params.get("routeType");
  return {status:"PUBLISHED",
    ...(difficulty&&difficulties.includes(difficulty as typeof difficulties[number])?{difficulty:difficulty as typeof difficulties[number]}:{}),
    ...(routeType&&routeTypes.includes(routeType as typeof routeTypes[number])?{routeType:routeType as typeof routeTypes[number]}:{}),
    ...(q?{OR:[...["nameKk","nameRu","nameEn","districtKk","districtRu","districtEn"].map(key=>({[key]:{contains:q,mode:"insensitive"}})),
      {peak:{is:{status:"PUBLISHED",OR:["nameKk","nameRu","nameEn"].map(key=>({[key]:{contains:q,mode:"insensitive"}}))}}}]}:{})};
}
