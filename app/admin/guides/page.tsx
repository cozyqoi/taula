import { Suspense } from "react";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { GuideProfilesAdmin } from "@/app/components/guide-profile-editor";
import { CatalogState } from "@/app/components/catalog-view";
async function Profiles() {
  await requireUser("Admin");
  const items=await db.user.findMany({where:{OR:[{role:"Guide"},{guideProfile:{isNot:null}}]},select:{id:true,name:true,role:true,guideProfile:{select:{publicName:true,status:true}}},orderBy:{createdAt:"desc"}});
  return <GuideProfilesAdmin items={items}/>;
}
export default function Page() {return <Suspense fallback={<CatalogState/>}><Profiles/></Suspense>;}
