import { ReviewsSection } from "@/app/components/reviews";
import { PeakWeather } from "@/app/components/peak-weather";
import { validWeatherCoordinates } from "@/lib/weather-shared";
import { currentUser } from "@/lib/access";
import { hikeDTO,hikeInclude,upcoming } from "@/lib/hikes";
import { CompletionControl,UpcomingHikes } from "@/app/components/hikes-view";
import { Suspense } from "react";
import { CatalogState } from "@/app/components/catalog-view";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { CatalogDetail } from "@/app/components/catalog-view";
import { routeInclude,publicRoute } from "@/lib/catalog-includes";
async function RoutePage({params}:{params:Promise<{slug:string}>}) {
  await connection();
  const {slug}=await params;const item=await db.route.findFirst({where:{slug,status:"PUBLISHED"},include:routeInclude});if(!item)notFound();
  const actor=await currentUser();
  const completion=actor?.role==="Tourist"?await db.routeCompletion.findUnique({where:{touristId_routeId:{touristId:actor.id,routeId:item.id}}}):null;
  const hikes=await db.hike.findMany({where:upcoming(item.id),include:hikeInclude,orderBy:{startsAt:"asc"}});
  return <main id="main" className="shell py-16 lg:py-24"><CatalogDetail kind="routes" item={JSON.parse(JSON.stringify(publicRoute(item)))}/>{actor?.role==="Tourist"&&<CompletionControl routeId={item.id} value={completion?.completedOn.toISOString()??null}/>} {item.peak?.status==="PUBLISHED"&&<PeakWeather route peak={{id:item.peak.id,nameKk:item.peak.nameKk,nameRu:item.peak.nameRu,nameEn:item.peak.nameEn,hasCoordinates:validWeatherCoordinates(item.peak.latitude,item.peak.longitude),version:item.peak.updatedAt.toISOString()}}/>}<ReviewsSection kind="routes" targetId={item.id} slug={item.slug} role={actor?.role??null}/><UpcomingHikes items={JSON.parse(JSON.stringify(hikes.map(hikeDTO)))}/></main>;
}

export default function Page(props:Parameters<typeof RoutePage>[0]){return <Suspense fallback={<CatalogState/>}><RoutePage {...props}/></Suspense>;}
