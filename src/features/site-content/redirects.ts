import { permanentRedirect } from "next/navigation";
import { publishedContent } from "./service";
import { redirectPairs } from "./schemas";
export async function maybeRedirect(path: string) {
  const data = await publishedContent<Record<string, unknown> | null>(
    "redirects",
    null,
  );
  const target = data && redirectPairs(data).find((p) => p.from === path)?.to;
  if (target) permanentRedirect(target);
}
