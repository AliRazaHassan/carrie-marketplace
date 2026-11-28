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
  const payments = (await configuredPaymentMode());
  const body = {
    status: database === "ok" ? "ok" : "degraded",
    database,
    payments: payments.mode,
    paymentsLive: payments.live,
    email: (await getConfiguredEmailProvider()).configured ? (await getConfiguredEmailProvider()).name : "not_configured",
    ai: (await aiConfigured()) ? "llm" : "catalog-search",
    latencyMs: Date.now() - started,
  };
  return NextResponse.json(body, { status: database === "ok" ? 200 : 503 });
}

