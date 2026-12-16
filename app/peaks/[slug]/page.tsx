import { ReviewsSection } from "@/app/components/reviews";
import { PeakWeather } from "@/app/components/peak-weather";
import { validWeatherCoordinates } from "@/lib/weather-shared";
import { currentUser } from "@/lib/access";
import { withRouteRatings } from "@/lib/reviews";
import { Suspense } from "react";
import { CatalogState } from "@/app/components/catalog-view";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { CatalogDetail } from "@/app/components/catalog-view";
import { routeInclude,publicRoute } from "@/lib/catalog-includes";
async function PeakPage({params}:{params:Promise<{slug:string}>}) {
  await connection();
  const {slug}=await params;const item=await db.peak.findFirst({where:{slug,status:"PUBLISHED"},include:{routes:{where:{status:"PUBLISHED"},orderBy:{nameEn:"asc"},include:routeInclude}}});if(!item)notFound();
  const actor=await currentUser();
  return <main id="main" className="shell py-16 lg:py-24"><CatalogDetail kind="peaks" item={JSON.parse(JSON.stringify(item))} related={JSON.parse(JSON.stringify(await withRouteRatings(item.routes.map(publicRoute))))}/><PeakWeather peak={{id:item.id,nameKk:item.nameKk,nameRu:item.nameRu,nameEn:item.nameEn,hasCoordinates:validWeatherCoordinates(item.latitude,item.longitude),version:item.updatedAt.toISOString()}}/><ReviewsSection kind="peaks" targetId={item.id} slug={item.slug} role={actor?.role??null}/></main>;
}

export default function Page(props:Parameters<typeof PeakPage>[0]){return <Suspense fallback={<CatalogState/>}><PeakPage {...props}/></Suspense>;}
