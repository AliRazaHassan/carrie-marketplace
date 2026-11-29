/** Model output may name a real product while inventing its host. Keep navigation on this marketplace. */
export function groundedLinks(reply: string, seen: ReadonlyMap<string, unknown>) {
  return reply.replace(/https?:\/\/[^\s<>()[\]"'`]+/gi, url => {
    try {
      const parsed = new URL(url);
      const match = /^\/products\/([a-z0-9-]+)\/?$/.exec(parsed.pathname);
      return match && seen.has(match[1]) ? `/products/${match[1]}` : "[link removed]";
    } catch { return "[link removed]"; }
  }).replace(/\/products\/([a-z0-9-]+)/g, (url, slug: string) => seen.has(slug) ? url : "[link removed]");
}
