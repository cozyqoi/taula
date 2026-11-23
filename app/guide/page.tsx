import { requireUser } from "@/lib/access";
import { AccountView } from "../components/account-view";
export default async function Guide() {
const user=await requireUser("Guide");
return <AccountView user={{...user,createdAt:user.createdAt.toISOString()}} mode="guide"/>;
}
