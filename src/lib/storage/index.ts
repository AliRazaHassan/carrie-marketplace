import { db } from "@/lib/db";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "@/lib/auth/tokens";
import { AppError } from "@/lib/errors";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_CHAT_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const SIGNATURES: {
  ext: string;
  mime: string;
  test: (b: Buffer) => boolean;
}[] = [
  {
    ext: "jpg",
    mime: "image/jpeg",
    test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    ext: "png",
    mime: "image/png",
    test: (b) =>
      b
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    ext: "webp",
    mime: "image/webp",
    test: (b) =>
      b.subarray(0, 4).toString("ascii") === "RIFF" &&
      b.subarray(8, 12).toString("ascii") === "WEBP",
  },
  {
    ext: "gif",
    mime: "image/gif",
    test: (b) =>
      b.subarray(0, 6).toString("ascii") === "GIF87a" ||
      b.subarray(0, 6).toString("ascii") === "GIF89a",
  },
];

const CHAT_SIGNATURES: {
  ext: string;
  mime: string;
  test: (b: Buffer) => boolean;
}[] = [
  ...SIGNATURES.filter((s) => s.ext !== "gif"),
  {
    ext: "pdf",
    mime: "application/pdf",
    test: (b) => b.subarray(0, 5).toString("ascii") === "%PDF-",
  },
  {
    ext: "doc",
    mime: "application/msword",
    test: (b) =>
      b.length > 8 &&
      b[0] === 0xd0 &&
      b[1] === 0xcf &&
      b[2] === 0x11 &&
      b[3] === 0xe0,
  },
  {
    ext: "docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    test: (b) =>
      b.subarray(0, 2).toString("ascii") === "PK" &&
      b.includes(Buffer.from("word/")),
  },
];

/** Identifies an image by magic bytes (never trusts the client's filename or MIME type). SVG is rejected. */
export function sniffImage(buf: Buffer): { ext: string; mime: string } | null {
  const hit = SIGNATURES.find((s) => buf.length > 12 && s.test(buf));
  return hit ? { ext: hit.ext, mime: hit.mime } : null;
}

/** Chat attachments: images + PDF/DOC/DOCX/TXT. Never trusts client MIME. Executables rejected. */
export function sniffChatAttachment(
  buf: Buffer,
  originalName: string,
): { ext: string; mime: string } | null {
  if (buf.length < 4) return null;
  const hit = CHAT_SIGNATURES.find((s) => s.test(buf));
  if (hit) return { ext: hit.ext, mime: hit.mime };
  const lower = originalName.toLowerCase();
  if (lower.endsWith(".txt") || lower.endsWith(".text")) {
    // Plain text: reject NUL bytes and high binary ratios.
    if (buf.includes(0)) return null;
    const sample = buf.subarray(0, Math.min(buf.length, 4096));
    let nonText = 0;
    for (const byte of sample) {
      if (byte < 9 || (byte > 13 && byte < 32)) nonText += 1;
    }
    if (nonText / sample.length > 0.02) return null;
    return { ext: "txt", mime: "text/plain; charset=utf-8" };
  }
  return null;
}

export const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain; charset=utf-8",
};

export function uploadRoot(): string {
  return path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads");
}

function assertSafeScope(scope: string) {
  if (!/^[a-z0-9/_-]+$/i.test(scope) || scope.includes(".."))
    throw new Error("invalid storage scope");
}

/** Stores an uploaded image under /uploads/<scope>/ and returns its public URL path. */
export async function storeImage(
  scope: string,
  buf: Buffer,
): Promise<{ url: string; mime: string; bytes: number }> {
  if (buf.length === 0)
    throw new AppError("VALIDATION_FAILED", "The file is empty");
  if (buf.length > MAX_UPLOAD_BYTES)
    throw new AppError("VALIDATION_FAILED", "Images must be 5 MB or smaller");
  const kind = sniffImage(buf);
  if (!kind)
    throw new AppError(
      "VALIDATION_FAILED",
      "Upload a JPEG, PNG, WebP or GIF image",
    );
  assertSafeScope(scope);
  const name = `${randomToken(12)}.${kind.ext}`;
  const storagePath = `${scope}/${name}`;
  await db.storedFile.create({
    data: { path: storagePath, mime: kind.mime, data: new Uint8Array(buf) },
  });
  return { url: `/uploads/${storagePath}`, mime: kind.mime, bytes: buf.length };
}

/**
 * Private chat/support attachments — never exposed via public /uploads.
 * Returns a storageKey relative to upload root (private/chat/...).
 * New attachments are database-backed. Local disk is used only to recover legacy files.
 */
export async function storePrivateAttachment(
  conversationId: string,
  buf: Buffer,
  originalName: string,
): Promise<{
  storageKey: string;
  mime: string;
  bytes: number;
  sha256: string;
  ext: string;
}> {
  if (buf.length === 0)
    throw new AppError("VALIDATION_FAILED", "The file is empty");
  if (buf.length > MAX_CHAT_ATTACHMENT_BYTES)
    throw new AppError(
      "VALIDATION_FAILED",
      "Attachments must be 10 MB or smaller",
    );
  const kind = sniffChatAttachment(buf, originalName);
  if (!kind)
    throw new AppError(
      "VALIDATION_FAILED",
      "Allowed types: JPG, PNG, WebP, PDF, DOC, DOCX, TXT",
    );
  if (!/^[a-z0-9_-]+$/i.test(conversationId))
    throw new AppError("VALIDATION_FAILED", "Invalid conversation");
  const relativeDir = path.posix.join("private", "chat", conversationId);
  assertSafeScope(relativeDir);
  const name = `${randomToken(16)}.${kind.ext}`;
  const storageKey = `${relativeDir}/${name}`;
  await db.storedFile.create({
    data: { path: storageKey, mime: kind.mime, data: new Uint8Array(buf) },
  });
  const sha256 = createHash("sha256").update(buf).digest("hex");
  return {
    storageKey,
    mime: kind.mime,
    bytes: buf.length,
    sha256,
    ext: kind.ext,
  };
}

export async function readPrivateAttachment(
  storageKey: string,
): Promise<Buffer | null> {
  if (
    !storageKey.startsWith("private/") ||
    storageKey.includes("..") ||
    storageKey.includes("\\")
  )
    return null;
  const asset = await db.storedFile.findUnique({ where: { path: storageKey } });
  if (asset) return Buffer.from(asset.data);
  const root = uploadRoot();
  const file = path.resolve(root, ...storageKey.split("/"));
  if (!file.startsWith(root + path.sep)) return null;
  try {
    const data = await readFile(file);
    const kind = sniffChatAttachment(data, file);
    if (kind && data.length <= MAX_CHAT_ATTACHMENT_BYTES)
      await db.storedFile.upsert({
        where: { path: storageKey },
        create: {
          path: storageKey,
          mime: kind.mime,
          data: new Uint8Array(data),
        },
        update: {},
      });
    return data;
  } catch {
    return null;
  }
}

export async function readUpload(
  segments: string[],
): Promise<{ data: Buffer; mime: string } | null> {
  if (
    segments.some(
      (s) =>
        s === ".." || s.includes("\\") || s.startsWith(".") || s === "private",
    )
  )
    return null;
  const root = uploadRoot();
  const file = path.resolve(root, ...segments);
  if (!file.startsWith(root + path.sep)) return null;
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (
    !mime ||
    ext === "pdf" ||
    ext === "doc" ||
    ext === "docx" ||
    ext === "txt"
  )
    return null;
  const asset = await db.storedFile.findUnique({
    where: { path: segments.join("/") },
  });
  if (asset) return { data: Buffer.from(asset.data), mime: asset.mime };
  try {
    const data = await readFile(file);
    if (data.length <= MAX_UPLOAD_BYTES)
      await db.storedFile.upsert({
        where: { path: segments.join("/") },
        create: { path: segments.join("/"), mime, data: new Uint8Array(data) },
        update: {},
      });
    return { data, mime };
  } catch {
    return null;
  }
}
