import { AuthForm } from "../components/auth-form";
export default async function Register({searchParams}:{searchParams:Promise<{returnTo?:string}>}) { const {returnTo}=await searchParams;return <AuthForm mode="register" returnTo={returnTo}/>; }
