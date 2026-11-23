import { AuthForm } from "../components/auth-form";
export default async function Login({searchParams}:{searchParams:Promise<{notice?:string}>}) {
const {notice}=await searchParams;
return <AuthForm mode="login" notice={notice}/>;
}
