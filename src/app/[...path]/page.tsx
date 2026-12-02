import { notFound } from "next/navigation";
import { maybeRedirect } from "@/features/site-content/redirects";
export default async function OldUrl({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  await maybeRedirect("/" + (await params).path.join("/"));
  notFound();
}
