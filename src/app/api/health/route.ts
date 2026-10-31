import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    const e = env();
    return NextResponse.json({
      ok: true,
      service: "carrie-vendor-acquisition",
      database: "up",
      email: e.EMAIL_PROVIDER,
      ai: e.AI_PROVIDER,
      places: !!process.env.GOOGLE_PLACES_API_KEY,
      whatsapp: !!process.env.WHATSAPP_ACCESS_TOKEN,
      carrieBridge: !!process.env.CARRIE_API_URL,
    });
  } catch {
    return NextResponse.json({ ok: false, database: "down" }, { status: 503 });
  }
}
