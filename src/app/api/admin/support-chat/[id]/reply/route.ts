import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { replyAsAgent, supportReplySchema } from "@/features/support-inbox/service";

export const POST = api<{ id: string }>(async ({ actor, params, req }) => {
  const input = await parseJson(req, supportReplySchema);
  const conversation = await replyAsAgent(actor, params.id, input);
  return NextResponse.json({ conversation });
});
