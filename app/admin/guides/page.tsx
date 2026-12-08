import { Suspense } from "react";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { GuideProfilesAdmin } from "@/app/components/guide-profile-editor";
import { CatalogState } from "@/app/components/catalog-view";
async function Profiles({searchParams}:{searchParams:Promise<{notice?:string}>}) {
  await requireUser("Admin");
  const {notice}=await searchParams;
  const items=await db.user.findMany({where:{role:{not:"Admin"},OR:[{role:"Guide"},{guideProfile:{isNot:null}}],NOT:{guideProfile:{is:{status:"ARCHIVED"}}}},select:{id:true,name:true,role:true,guideProfile:{select:{publicName:true,status:true}}},orderBy:{createdAt:"desc"}});
  return <GuideProfilesAdmin items={items} notice={notice}/>;
}
export default function Page(props:Parameters<typeof Profiles>[0]) {return <Suspense fallback={<CatalogState/>}><Profiles {...props}/></Suspense>;}
