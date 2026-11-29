import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { hikeDTO,hikeInclude,upcoming } from "@/lib/hikes";
import { GuidesView } from "@/app/components/hikes-view";
import { CatalogState } from "@/app/components/catalog-view";
async function Guides(){await connection();const items=await db.hike.findMany({where:upcoming(),include:hikeInclude,orderBy:{startsAt:"asc"}});return <GuidesView items={JSON.parse(JSON.stringify(items.map(hikeDTO)))}/>;}
export default function Page(){return <Suspense fallback={<CatalogState/>}><Guides/></Suspense>;}
