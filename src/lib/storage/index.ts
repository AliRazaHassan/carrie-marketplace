import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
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
  const name = `${randomToken(12)}.${kind.ext}`;
  if (process.env.STORAGE_DRIVER === "s3") {
    await objectStore().send(new PutObjectCommand({ Bucket: bucket(), Key: `marketplace-uploads/${scope}/${name}`, Body: buf, ContentType: kind.mime, CacheControl: "public, max-age=31536000, immutable" }));
    return { url: `/uploads/${scope}/${name}`, mime: kind.mime, bytes: buf.length };
  }
  const dir = path.join(uploadRoot(), scope);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
  return { url: `/uploads/${scope}/${name}`, mime: kind.mime, bytes: buf.length };
}

export async function readUpload(segments: string[]): Promise<{ data: Buffer; mime: string } | null> {
  if (segments.some((s) => s === ".." || s.includes("\\") || s.startsWith("."))) return null;
  if (process.env.STORAGE_DRIVER === "s3") {
    const ext = path.extname(segments.at(-1) ?? "").slice(1).toLowerCase();
    if (!MIME_BY_EXT[ext]) return null;
    try {
      const result = await objectStore().send(new GetObjectCommand({ Bucket: bucket(), Key: "marketplace-uploads/" + segments.join("/") }));
      return result.Body ? { data: Buffer.from(await result.Body.transformToByteArray()), mime: MIME_BY_EXT[ext] } : null;
    } catch (err) {
      if ((err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
  }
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


function bucket() {
  const value = process.env.S3_BUCKET;
  if (!value) throw new AppError("INTEGRATION_UNAVAILABLE", "S3_BUCKET is required for durable uploads");
  return value;
}

function objectStore() {
  return new S3Client({
    maxAttempts: 2,
    region: process.env.S3_REGION || "us-east-1",
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
      ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } : undefined,
  });
}
