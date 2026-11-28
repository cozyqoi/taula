import type { Prisma } from "@/generated/prisma/client";
import { difficulties } from "./catalog-shared";
export function publicRouteWhere(params:URLSearchParams):Prisma.RouteWhereInput {
  const q=(params.get("q")??"").trim().slice(0,200);
  const difficulty=params.get("difficulty"),collection=params.get("collection");
  return {status:"PUBLISHED",
    ...(difficulty&&difficulties.includes(difficulty as typeof difficulties[number])?{difficulty:difficulty as typeof difficulties[number]}:{}),
    ...(collection?{peak:{is:{memberships:{some:{collection:{slug:collection}}}}}}:{}),
    ...(q?{OR:[...["nameKk","nameRu","nameEn","districtKk","districtRu","districtEn"].map(key=>({[key]:{contains:q,mode:"insensitive"}})),
      {peak:{is:{status:"PUBLISHED",OR:["nameKk","nameRu","nameEn"].map(key=>({[key]:{contains:q,mode:"insensitive"}}))}}}]}:{})};
}
