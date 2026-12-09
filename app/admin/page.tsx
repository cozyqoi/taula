import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { AdminView } from "../components/admin-view";
export default async function Admin() {
const actor=await requireUser("Admin");
const users=await db.user.findMany({select:{id:true,name:true,email:true,role:true},orderBy:{createdAt:"desc"},take:100});
return <AdminView users={users} hasLegacyReviews={await db.review.count({where:{authorId:actor.id,purgedAt:null}})>0}/>;
}
