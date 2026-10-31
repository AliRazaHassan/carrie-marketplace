import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { listIntegrations } from "@/features/integrations/service";

export const GET = api(async ({ actor }) => {
  const integrations = await listIntegrations(actor);
  return NextResponse.json({ integrations });
});
