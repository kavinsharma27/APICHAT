import { currentUser } from "@clerk/nextjs";
import { redirect } from "next/navigation";

export default async function Home() {
  const user = await currentUser();
  
  if (!user) {
    // Redirect to login if not authenticated
    redirect("/auth/login");
  }
  
  // Redirect to chat list if authenticated
  redirect("/chatlist");
}
