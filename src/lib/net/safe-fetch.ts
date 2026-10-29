import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { AppError } from "@/lib/errors";

/** True for loopback, private, link-local, CGNAT, multicast and reserved ranges. */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80") || v6.startsWith("ff");
}

async function assertPublicHost(url: URL) {
  if (!/^https?:$/.test(url.protocol)) throw new AppError("VALIDATION_FAILED", "Only http(s) URLs can be researched");
  if (url.username || url.password) throw new AppError("VALIDATION_FAILED", "URLs with credentials are not allowed");
  if (url.port && !["80", "443", ""].includes(url.port)) throw new AppError("VALIDATION_FAILED", "Only standard web ports are allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new AppError("VALIDATION_FAILED", "Private hosts cannot be researched");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addrs.length === 0) throw new AppError("VALIDATION_FAILED", `Could not resolve ${host}`);
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new AppError("VALIDATION_FAILED", "Private network addresses cannot be researched");
}

/** Fetches a public web page with SSRF protection, redirect re-validation, timeout and size cap. */
export async function safeFetchText(rawUrl: string, opts: { maxBytes?: number; timeoutMs?: number } = {}): Promise<{ finalUrl: string; status: number; text: string; contentType: string }> {
  let url = new URL(rawUrl);
  const maxBytes = opts.maxBytes ?? 1_000_000;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHost(url);
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": "MarketplaceVendorResearch/1.0 (+contact: marketplace admin)", Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    const contentType = res.headers.get("content-type") ?? "";
    if (!res.body) return { finalUrl: url.toString(), status: res.status, text: "", contentType };
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
    await reader.cancel().catch(() => undefined);
    return { finalUrl: url.toString(), status: res.status, text: new TextDecoder().decode(Buffer.concat(chunks)).slice(0, maxBytes), contentType };
  }
  throw new AppError("VALIDATION_FAILED", "Too many redirects");
}
