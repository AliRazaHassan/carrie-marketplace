import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { downloadChatAttachment } from "@/features/chat-attachments/service";

export const runtime = "nodejs";

const CLIENT_COOKIE = "mp_ai";

export const GET = api<{ id: string }>(async ({ req, actor, params }) => {
  const clientKey = req.cookies.get(CLIENT_COOKIE)?.value ?? null;
  const file = await downloadChatAttachment({
    actor,
    clientKey,
    attachmentId: params.id,
    auditAccess: actor?.role === "ADMIN",
  });

  const disposition = `inline; filename="${file.originalName.replace(/"/g, "")}"`;
  return new NextResponse(new Uint8Array(file.data), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType.split(";")[0]!,
      "Content-Length": String(file.sizeBytes),
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
