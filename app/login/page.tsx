import { AuthForm } from "../components/auth-form";
export default async function Login({searchParams}:{searchParams:Promise<{notice?:string;returnTo?:string}>}) {
const {notice,returnTo}=await searchParams;
return <AuthForm mode="login" notice={notice} returnTo={returnTo}/>;
}
