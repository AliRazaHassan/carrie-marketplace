import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/server";

export default async function Home() {
  const actor = await getActor();
  redirect(actor ? "/admin/acquisition" : "/login");
}
