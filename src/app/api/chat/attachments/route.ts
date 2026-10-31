import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { randomToken } from "@/lib/auth/tokens";
import { MAX_CHAT_ATTACHMENT_BYTES } from "@/lib/storage";
import { uploadChatAttachment } from "@/features/chat-attachments/service";

export const runtime = "nodejs";

const CLIENT_COOKIE = "mp_ai";

export const POST = api(async ({ req, actor }) => {
  const existing = req.cookies.get(CLIENT_COOKIE)?.value;
  const clientKey = existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing) ? existing : randomToken(18);

  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_CHAT_ATTACHMENT_BYTES + 20_000) throw new AppError("VALIDATION_FAILED", "Attachments must be 10 MB or smaller");

  const form = await req.formData().catch(() => null);
  if (!form) throw new AppError("VALIDATION_FAILED", "Expected multipart form data");
  const conversationId = String(form.get("conversationId") ?? "").trim();
  if (!conversationId) throw new AppError("VALIDATION_FAILED", "Start a chat before attaching files");
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError("VALIDATION_FAILED", "Attach a file");

  const buf = Buffer.from(await file.arrayBuffer());
  const uploaded = await uploadChatAttachment({
    actor,
    clientKey,
    conversationId,
    originalName: file.name || "attachment",
    buf,
  });

  const res = NextResponse.json({ attachment: uploaded });
  if (!existing) {
    res.cookies.set(CLIENT_COOKIE, clientKey, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  return res;
});
