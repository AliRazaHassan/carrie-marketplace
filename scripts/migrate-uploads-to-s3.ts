/** Copies local vendor images to S3 without changing URLs or deleting originals. Dry-run by default. */
import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { sniffImage, uploadRoot } from "../src/lib/storage";

async function main() {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("Set S3_BUCKET and storage credentials before migration");
  const client = new S3Client({ region: process.env.S3_REGION || "us-east-1", endpoint: process.env.S3_ENDPOINT || undefined, forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true", credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } : undefined });
  let copied = 0;
  let skipped = 0;
  const root = uploadRoot();
  async function walk(dir: string) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) { await walk(absolute); continue; }
      if (!entry.isFile()) continue;
      const data = await readFile(absolute);
      const image = sniffImage(data);
      if (!image) { skipped++; continue; }
      const key = "marketplace-uploads/" + path.relative(root, absolute).split(path.sep).join("/");
      if (process.argv.includes("--apply")) await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: data, ContentType: image.mime }));
      copied++;
    }
  }
  await walk(root);
  console.log(JSON.stringify({ mode: process.argv.includes("--apply") ? "copied" : "dry-run", images: copied, skipped, originalsDeleted: false }));
}
main().catch((err) => { console.error(err instanceof Error ? err.message : "Migration failed"); process.exitCode = 1; });
