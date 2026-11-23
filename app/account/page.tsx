import { requireUser } from "@/lib/access";
import { AccountView } from "../components/account-view";
export default async function Account({searchParams}:{searchParams:Promise<{notice?:string}>}) {
const user=await requireUser(), {notice}=await searchParams;
return <AccountView user={{...user,createdAt:user.createdAt.toISOString()}} notice={notice}/>;
}
