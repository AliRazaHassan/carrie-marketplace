import { redirect } from "next/navigation";

export const metadata = { title: "Carrie · Abundance Exchange" };

/** Carrie lives in the storefront widget — /chat opens it on the home shop experience. */
export default function ChatPage() {
  redirect("/?carrie=1");
}
