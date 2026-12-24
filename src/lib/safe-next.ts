const BASE = "http://same-origin.invalid";

/**
 * Returns a post-login destination only if a browser would keep it on this site.
 * Prefix checks alone are not enough: browsers read "/\host" as "//host" and drop tabs and newlines.
 */
export function safeNext(next: string | undefined, fallback: string): string {
  if (!next?.startsWith("/")) return fallback;
  try {
    const url = new URL(next, BASE);
    const path = url.pathname + url.search + url.hash;
    // "/.//host" stays on this origin but normalizes to "//host", which would leave it on the next navigation.
    return url.origin === BASE && !path.startsWith("//") ? path : fallback;
  } catch {
    return fallback;
  }
}
