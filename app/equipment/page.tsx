import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { equipmentWhere } from "@/lib/rentals";
import { EquipmentView } from "../components/equipment-view";
import { CatalogState } from "../components/catalog-view";
async function Catalogue({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){await connection();const p=await searchParams,filters:Record<string,string>={};for(const k of ["q","category","min","max"])filters[k]=typeof p[k]==="string"?p[k]:"";const items=await db.equipment.findMany({where:equipmentWhere(new URLSearchParams(filters)),orderBy:[{nameEn:"asc"},{id:"asc"}]});return <EquipmentView key={JSON.stringify(filters)} items={JSON.parse(JSON.stringify(items))} filters={filters}/>;}
export default function Page(props:Parameters<typeof Catalogue>[0]){return <Suspense fallback={<CatalogState/>}><Catalogue {...props}/></Suspense>;}
