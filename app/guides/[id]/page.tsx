import { Suspense } from "react";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { guideSelect,publishedGuide } from "@/lib/guides";
import { hikeDTO,hikeInclude,upcoming } from "@/lib/hikes";
import { GuideProfileDetail } from "@/app/components/guides-view";
import { CatalogState } from "@/app/components/catalog-view";
async function Guide({params}:{params:Promise<{id:string}>}) {
  const {id}=await params,actor=await currentUser();
  const privateAccess=actor?.role==="Admin"||actor?.role==="Guide"&&actor.id===id;
  const profile=await db.guideProfile.findFirst({where:{userId:id,...(!privateAccess?publishedGuide:{})},select:guideSelect});
  if(!profile||profile.status==="ARCHIVED")notFound();
  const isPublic=!!await db.guideProfile.findFirst({where:{userId:id,...publishedGuide},select:{userId:true}});
  if(!isPublic&&!privateAccess)notFound();
  const hikes=await db.hike.findMany({where:{...upcoming(),guideId:id},include:hikeInclude,orderBy:{startsAt:"asc"}});
  return <GuideProfileDetail profile={JSON.parse(JSON.stringify(profile))} hikes={JSON.parse(JSON.stringify(hikes.map(hikeDTO)))} preview={!isPublic}/>;
}
export default function Page(props:Parameters<typeof Guide>[0]) {return <Suspense fallback={<CatalogState/>}><Guide {...props}/></Suspense>;}
