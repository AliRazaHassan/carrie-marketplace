import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getConfiguredEmailProvider } from "@/lib/email";
import { aiConfigured } from "@/lib/ai/openai";
import { configuredPaymentMode } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  let database = "ok";
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    database = "unavailable";
  }
  // Integration lookups read the database; when it is down, report "degraded" instead of a bare 500.
  const settled = async <T,>(f: () => Promise<T>, fallback: T) => (database === "ok" ? f().catch(() => fallback) : fallback);
  const payments = await settled(configuredPaymentMode, { mode: "unavailable", live: false } as Awaited<ReturnType<typeof configuredPaymentMode>>);
  const emailProvider = await settled(getConfiguredEmailProvider, null);
  const body = {
    status: database === "ok" ? "ok" : "degraded",
    database,
    payments: payments.mode,
    paymentsLive: payments.live,
    email: emailProvider?.configured ? emailProvider.name : "not_configured",
    ai: (await settled(aiConfigured, false)) ? "llm" : "catalog-search",
    latencyMs: Date.now() - started,
  };
  return NextResponse.json(body, { status: database === "ok" ? 200 : 503 });
}

