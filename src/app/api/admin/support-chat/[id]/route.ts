import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { getSupportConversation, markSupportRead, supportStatusSchema, updateSupportConversation } from "@/features/support-inbox/service";

export const GET = api<{ id: string }>(async ({ actor, params }) => {
  const conversation = await getSupportConversation(actor, params.id);
  await markSupportRead(actor, params.id);
  return NextResponse.json({ conversation });
});

export const PATCH = api<{ id: string }>(async ({ actor, params, req }) => {
  const input = await parseJson(req, supportStatusSchema);
  const conversation = await updateSupportConversation(actor, params.id, input);
  return NextResponse.json({ conversation });
});
