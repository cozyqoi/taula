import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { guideSelect } from "@/lib/guides";
import { emptyGuideProfile } from "@/lib/guide-shared";
import { GuideProfileEditor } from "@/app/components/guide-profile-editor";
import { CatalogState } from "@/app/components/catalog-view";
async function Editor({params}:{params:Promise<{id:string}>}) {
  await requireUser("Admin");const {id}=await params;
  const target=await db.user.findUnique({where:{id},select:{role:true,guideProfile:{select:guideSelect}}});
  if(!target||target.role!=="Guide"&&!target.guideProfile)notFound();
  return <GuideProfileEditor profile={JSON.parse(JSON.stringify(target.guideProfile??emptyGuideProfile(id)))} canPublish={target.role==="Guide"} admin/>;
}
export default function Page(props:Parameters<typeof Editor>[0]) {return <Suspense fallback={<CatalogState/>}><Editor {...props}/></Suspense>;}
