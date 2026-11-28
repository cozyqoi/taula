import type { Prisma } from "@/generated/prisma/client";
export const peakInclude={memberships:{include:{collection:true}}} satisfies Prisma.PeakInclude;
export const routeInclude={peak:{include:peakInclude},gpxAsset:{select:{id:true,originalName:true}}} satisfies Prisma.RouteInclude;
type PublicRoute=Prisma.RouteGetPayload<{include:typeof routeInclude}>;
export function publicRoute(item:PublicRoute){
  return {...item,collections:item.peak?.memberships.map(m=>m.collection)??[],peak:item.peak?.status==="PUBLISHED"?item.peak:null};
}
