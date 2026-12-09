import {requireUser} from "@/lib/access";
import {ReviewManagement} from "@/app/components/reviews";
export default async function Page(){const actor=await requireUser();return <ReviewManagement role={actor.role}/>;}
