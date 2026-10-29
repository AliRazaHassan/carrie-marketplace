"use client";

import { useCallback, useRef, useState } from "react";

export type ApiError = { code: string; message: string; details?: unknown };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export async function apiCall<T = unknown>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body instanceof FormData ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      credentials: "same-origin",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: json?.error ?? { code: "HTTP_" + res.status, message: res.status === 404 ? "Not found" : "Something went wrong. Please try again." } };
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, error: { code: "NETWORK", message: "Network error — check your connection and try again." } };
  }
}

/** Calls an API with an in-flight guard so repeated clicks never send duplicate requests. */
export function useApi() {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const call = useCallback(async <T = unknown>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> => {
    if (inFlight.current) return { ok: false, error: { code: "IN_FLIGHT", message: "Please wait…" } };
    inFlight.current = true;
    setPending(true);
    try {
      return await apiCall<T>(method, url, body);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }, []);
  return { call, pending };
}

/** Maps API validation details onto form fields. */
export function fieldErrors(error: ApiError | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (error && Array.isArray(error.details)) {
    for (const d of error.details as { path: string; message: string }[]) if (d.path && !out[d.path]) out[d.path] = d.message;
  }
  return out;
}
