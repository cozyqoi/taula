import { Suspense } from "react";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { guideSelect } from "@/lib/guides";
import { emptyGuideProfile } from "@/lib/guide-shared";
import { GuideProfileEditor } from "@/app/components/guide-profile-editor";
import { CatalogState } from "@/app/components/catalog-view";
async function Editor() {
  const actor=await requireUser("Guide");
  const profile=await db.guideProfile.findUnique({where:{userId:actor.id},select:guideSelect});
  return <GuideProfileEditor profile={JSON.parse(JSON.stringify(profile??emptyGuideProfile(actor.id)))} canPublish/>;
}
export default function Page() {return <Suspense fallback={<CatalogState/>}><Editor/></Suspense>;}
