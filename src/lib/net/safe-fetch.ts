import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { AppError } from "@/lib/errors";

export function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
  if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7));
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

async function assertPublicUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError("BAD_REQUEST", "Invalid URL");
  }
  if (!/^https?:$/i.test(url.protocol)) throw new AppError("BAD_REQUEST", "Only http(s) URLs are allowed");
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new AppError("BAD_REQUEST", "Private network addresses cannot be researched");
  }
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new AppError("BAD_REQUEST", "Private network addresses cannot be researched");
    return url;
  }
  const records = await lookup(host, { all: true }).catch(() => {
    throw new AppError("BAD_REQUEST", "Could not resolve host");
  });
  for (const r of records) {
    if (isPrivateAddress(r.address)) throw new AppError("BAD_REQUEST", "Private network addresses cannot be researched");
  }
  return url;
}

const MAX_REDIRECTS = 5;

/** Follows redirects by hand so every hop is checked, not just the first URL. */
async function fetchPublic(rawUrl: string, signal: AbortSignal) {
  let url = await assertPublicUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      signal,
      headers: { "User-Agent": "CarrieVendorAcquisition/0.1 (+research; respectful)" },
    });
    const location = res.headers.get("location");
    if (![301, 302, 303, 307, 308].includes(res.status) || !location) return { res, url };
    await res.body?.cancel();
    url = await assertPublicUrl(new URL(location, url).toString());
  }
  throw new AppError("BAD_REQUEST", "Too many redirects");
}

export async function safeFetchText(rawUrl: string, timeoutMs = 12_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const { res, url } = await fetchPublic(rawUrl, ctrl.signal);
    const contentType = res.headers.get("content-type") ?? "";
    const text = await res.text();
    return { status: res.status, contentType, text: text.slice(0, 500_000), finalUrl: url.toString() };
  } finally {
    clearTimeout(t);
  }
}
