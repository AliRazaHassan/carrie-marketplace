import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function keyFromEnv(): Buffer {
  const secret = process.env.SESSION_SECRET ?? process.env.SECRET_ENCRYPTION_KEY;
  if (!secret || secret.length < 16) throw new Error("SESSION_SECRET is required to encrypt integration secrets");
  return createHash("sha256").update(secret).digest();
}

/** Encrypts a UTF-8 secret for database storage. Never log or return ciphertext to clients as plaintext. */
export function encryptSecret(plain: string): { ciphertext: string; nonce: string } {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFromEnv(), nonce);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { ciphertext: Buffer.concat([enc, tag]).toString("base64"), nonce: nonce.toString("base64") };
}

export function decryptSecret(ciphertext: string, nonce: string): string {
  const raw = Buffer.from(ciphertext, "base64");
  const data = raw.subarray(0, raw.length - 16);
  const tag = raw.subarray(raw.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", keyFromEnv(), Buffer.from(nonce, "base64"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
