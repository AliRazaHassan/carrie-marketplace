import { api } from "@/lib/http";
import { requireActor } from "@/lib/auth/actor";
import { AppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { MAX_UPLOAD_BYTES, storeImage } from "@/lib/storage";

export const runtime = "nodejs";

export const POST = api(async ({ req, actor }) => {
  const user = requireActor(actor);
  let scope: string;
  if (user.role === "ADMIN") scope = "admin";
  else if (
    user.role === "VENDOR" &&
    user.vendorId &&
    user.vendorStatus !== "SUSPENDED"
  )
    scope = `vendors/${user.vendorId}`;
  else
    throw new AppError(
      "FORBIDDEN",
      "Only vendors and admins can upload images",
    );
  await enforceRateLimit(
    `upload:${user.userId}`,
    60,
    3600,
    "Upload limit reached. Try again later.",
  );
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_UPLOAD_BYTES + 10_000)
    throw new AppError("VALIDATION_FAILED", "Images must be 5 MB or smaller");
  // Bound the actual stream too: Content-Length can be absent or untrusted.
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  const reader = req.body?.getReader();
  if (reader)
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_UPLOAD_BYTES + 10000) {
        await reader.cancel();
        throw new AppError(
          "VALIDATION_FAILED",
          "Images must be 5 MB or smaller",
        );
      }
      chunks.push(new Uint8Array(chunk.value));
    }
  const form = await new Response(new Blob(chunks), {
    headers: { "Content-Type": req.headers.get("content-type") || "" },
  })
    .formData()
    .catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    throw new AppError("VALIDATION_FAILED", "Attach an image file");
  const stored = await storeImage(scope, Buffer.from(await file.arrayBuffer()));
  return { url: stored.url };
});
