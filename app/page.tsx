import { connection } from "next/server";
import HomeView from "./components/home-view";
export default async function Home(){
  await connection();
  return <HomeView year={new Date().getFullYear()}/>;
}
