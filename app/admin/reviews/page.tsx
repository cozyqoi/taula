import {requireUser} from "@/lib/access";
import {ReviewManagement} from "@/app/components/reviews";
export default async function Page(){await requireUser("Admin");return <ReviewManagement admin role="Admin"/>;}
