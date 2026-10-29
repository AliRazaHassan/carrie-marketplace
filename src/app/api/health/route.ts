import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getEmailProvider } from "@/lib/email";
import { aiConfigured } from "@/lib/ai/openai";
import { paymentMode } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  let database = "ok";
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    database = "unavailable";
  }
  const payments = paymentMode();
  const body = {
    status: database === "ok" ? "ok" : "degraded",
    database,
    payments: payments.mode,
    paymentsLive: payments.mode === "stripe" && (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_live_"),
    email: getEmailProvider().configured ? getEmailProvider().name : "not_configured",
    ai: aiConfigured() ? "llm" : "catalog-search",
    latencyMs: Date.now() - started,
  };
  return NextResponse.json(body, { status: database === "ok" ? 200 : 503 });
}
