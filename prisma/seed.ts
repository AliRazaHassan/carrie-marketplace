/**
 * Bootstrap seed for the standalone Vendor Acquisition app.
 *
 * Usage:
 *   npm run db:seed                 (empty DB only)
 *   npm run db:seed -- --if-empty   (skip when users already exist)
 *   npm run db:seed -- --reset      (localhost only: wipe then seed)
 *   SEED_FORCE=1 SEED_ALLOW_PRODUCTION=1 npm run db:seed -- --force
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { ensureFoundingCampaign } from "@/features/vendor-acquisition/campaigns";

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || process.env.SEED_ADMIN_PASSWORD || "AdminPass-2026!";
const ADMIN_NAME = process.env.ADMIN_NAME || "Acquisition Admin";

async function guard(): Promise<boolean> {
  const url = process.env.DATABASE_URL ?? "";
  const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
  if (process.env.NODE_ENV === "production" && !process.env.SEED_ALLOW_PRODUCTION) {
    throw new Error("Refusing to seed in production (set SEED_ALLOW_PRODUCTION=1 for staging).");
  }
  const users = await db.user.count();
  const force = process.argv.includes("--force") || process.env.SEED_FORCE === "1";
  if (force) {
    if (!local && !process.env.SEED_ALLOW_PRODUCTION) {
      throw new Error("--force / SEED_FORCE requires SEED_ALLOW_PRODUCTION=1 outside localhost.");
    }
    const tables = await db.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
    `;
    if (tables.length) {
      await db.$executeRawUnsafe(
        `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`,
      );
      console.log("Database wiped (--force / SEED_FORCE); reseeding.");
    }
    return true;
  }
  if (process.argv.includes("--if-empty")) {
    if (users > 0) {
      // Still rotate/sync bootstrap admin from env so Render env updates take effect.
      const passwordHash = await hashPassword(ADMIN_PASSWORD);
      await db.user.upsert({
        where: { email: ADMIN_EMAIL },
        update: { passwordHash, name: ADMIN_NAME, role: "ADMIN", status: "ACTIVE" },
        create: {
          email: ADMIN_EMAIL,
          passwordHash,
          name: ADMIN_NAME,
          role: "ADMIN",
          status: "ACTIVE",
        },
      });
      console.log("Users already exist; synced admin from env, skipped full seed (--if-empty).");
      return false;
    }
    return true;
  }
  if (process.argv.includes("--reset")) {
    if (!local) throw new Error("--reset is only allowed against a localhost database.");
    const tables = await db.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
    `;
    if (tables.length) {
      await db.$executeRawUnsafe(
        `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`,
      );
      console.log("Local database wiped (--reset).");
    }
  } else if (users > 0) {
    throw new Error(
      `Database already has ${users} users. Use --reset (localhost), --if-empty, or SEED_FORCE=1 with SEED_ALLOW_PRODUCTION.`,
    );
  }
  return true;
}

async function main() {
  if (!(await guard())) return;

  const marketplaceName = process.env.MARKETPLACE_NAME || "Carrie Marketplace";
  const supportEmail = process.env.MARKETPLACE_SUPPORT_EMAIL || "support@example.com";

  await db.appSettings.upsert({
    where: { id: 1 },
    update: { marketplaceName, supportEmail },
    create: {
      id: 1,
      marketplaceName,
      supportEmail,
      recruitmentCategories: ["wellness", "fitness", "beauty", "home"],
      recruitmentTargetLocation: null,
      recruitmentWeights: {},
      acquisitionConfig: {},
    },
  });

  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  const admin = await db.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: { passwordHash, name: ADMIN_NAME, role: "ADMIN", status: "ACTIVE" },
    create: {
      email: ADMIN_EMAIL,
      passwordHash,
      name: ADMIN_NAME,
      role: "ADMIN",
      status: "ACTIVE",
    },
  });

  await ensureFoundingCampaign({
    userId: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
  });

  console.log(JSON.stringify({
    ok: true,
    adminEmail: admin.email,
    marketplaceName,
    note: "Change ADMIN_PASSWORD before any shared/staging deploy.",
  }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
