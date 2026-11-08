/**
 * Sync bootstrap admin password/name from env without wiping data.
 * Safe to run on every deploy after seed --if-empty.
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";

async function main() {
  const email = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || process.env.SEED_ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || "Acquisition Admin";
  if (!password || password.length < 8) {
    throw new Error("ADMIN_PASSWORD (or SEED_ADMIN_PASSWORD) must be set (≥8 chars) to sync admin.");
  }
  const passwordHash = await hashPassword(password);
  const admin = await db.user.upsert({
    where: { email },
    update: { passwordHash, name, role: "ADMIN", status: "ACTIVE" },
    create: { email, passwordHash, name, role: "ADMIN", status: "ACTIVE" },
  });
  console.log(JSON.stringify({ ok: true, syncedAdmin: admin.email, role: admin.role }));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
