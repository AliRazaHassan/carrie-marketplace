import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "@/lib/auth/tokens";
import { AppError } from "@/lib/errors";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const SIGNATURES: { ext: string; mime: string; test: (b: Buffer) => boolean }[] = [
  { ext: "jpg", mime: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "png", mime: "image/png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: "webp", mime: "image/webp", test: (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP" },
  { ext: "gif", mime: "image/gif", test: (b) => b.subarray(0, 6).toString("ascii") === "GIF87a" || b.subarray(0, 6).toString("ascii") === "GIF89a" },
];

/** Identifies an image by magic bytes (never trusts the client's filename or MIME type). SVG is rejected. */
export function sniffImage(buf: Buffer): { ext: string; mime: string } | null {
  const hit = SIGNATURES.find((s) => buf.length > 12 && s.test(buf));
  return hit ? { ext: hit.ext, mime: hit.mime } : null;
}

export const MIME_BY_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml" };

export function uploadRoot(): string {
  return path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads");
}

/** Stores an uploaded image under /uploads/<scope>/ and returns its public URL path. */
export async function storeImage(scope: string, buf: Buffer): Promise<{ url: string; mime: string; bytes: number }> {
  if (buf.length === 0) throw new AppError("VALIDATION_FAILED", "The file is empty");
  if (buf.length > MAX_UPLOAD_BYTES) throw new AppError("VALIDATION_FAILED", "Images must be 5 MB or smaller");
  const kind = sniffImage(buf);
  if (!kind) throw new AppError("VALIDATION_FAILED", "Upload a JPEG, PNG, WebP or GIF image");
  if (!/^[a-z0-9/_-]+$/i.test(scope) || scope.includes("..")) throw new Error("invalid storage scope");
  const dir = path.join(uploadRoot(), scope);
  await mkdir(dir, { recursive: true });
  const name = `${randomToken(12)}.${kind.ext}`;
  await writeFile(path.join(dir, name), buf);
  return { url: `/uploads/${scope}/${name}`, mime: kind.mime, bytes: buf.length };
}

export async function readUpload(segments: string[]): Promise<{ data: Buffer; mime: string } | null> {
  if (segments.some((s) => s === ".." || s.includes("\\") || s.startsWith("."))) return null;
  const root = uploadRoot();
  const file = path.resolve(root, ...segments);
  if (!file.startsWith(root + path.sep)) return null;
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) return null;
  try {
    return { data: await readFile(file), mime };
  } catch {
    return null;
  }
}
