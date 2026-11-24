import "dotenv/config";
import { access, mkdir } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";
import { getEmailProvider } from "@/lib/email";
import { paymentMode } from "@/lib/payments";
import { uploadRoot } from "@/lib/storage";
import { DEFAULT_SETTINGS } from "@/features/settings/service";

async function main() {
  const failures: string[] = [];
  const appUrl = process.env.APP_URL;
  if (!appUrl || !URL.canParse(appUrl) || new URL(appUrl).protocol !== "https:") failures.push("Set APP_URL to the HTTPS storefront origin.");
  if ((process.env.SESSION_SECRET?.length ?? 0) < 32) failures.push("Set a SESSION_SECRET of at least 32 characters.");
  if ((process.env.CRON_SECRET?.length ?? 0) < 16) failures.push("Set CRON_SECRET for the maintenance jobs.");
  if (paymentMode().mode !== "stripe") failures.push("Configure Stripe with the matching API key and webhook secret.");
  const email = getEmailProvider();
  const sender = process.env.EMAIL_FROM || (email.name === "smtp" ? process.env.SMTP_USER : "");
  if (!email.configured || !sender || /@example\.(com|net|org)\b/i.test(sender)) {
    failures.push("Configure SMTP or Resend with a real sending mailbox. For SMTP run npm run email:verify on the deployment host.");
  }
  if (process.env.SEED_ALLOW_PRODUCTION || process.env.SEED_FORCE) failures.push("Remove demo seeding variables.");
  if (!process.env.UPLOAD_DIR || !path.isAbsolute(process.env.UPLOAD_DIR)) {
    failures.push("Set UPLOAD_DIR to the absolute path on the persistent production filesystem.");
  } else {
    try {
      await mkdir(uploadRoot(), { recursive: true });
      await access(uploadRoot(), constants.R_OK | constants.W_OK);
    } catch {
      failures.push("The upload directory is inaccessible to the app process.");
    }
  }

  try {
    const [admin, demoUsers, settings, commission, products] = await Promise.all([
      db.user.count({ where: { role: "ADMIN", status: "ACTIVE" } }),
      db.user.count({ where: { email: { endsWith: "@example.com" } } }),
      db.marketplaceSettings.findUnique({ where: { id: 1 } }),
      db.commissionRule.count({ where: { isActive: true, scope: "DEFAULT" } }),
      db.product.count({ where: { status: "PUBLISHED", vendor: { status: "ACTIVE" } } }),
    ]);

    if (!admin) failures.push("Create an active administrator with npm run db:bootstrap-admin.");
    if (demoUsers) failures.push("Use the production database without seeded example.com accounts.");
    if (!settings || settings.supportEmail === DEFAULT_SETTINGS.supportEmail) failures.push("Set the real support email in Admin → Settings.");
    if (!settings || settings.shippingPolicy === DEFAULT_SETTINGS.shippingPolicy || settings.returnPolicy === DEFAULT_SETTINGS.returnPolicy) {
      failures.push("Save the approved shipping and returns policies in Admin → Settings.");
    }
    if (commission !== 1) failures.push("Configure one active default commission rule.");
    if (!products) failures.push("Publish the first approved seller product.");
  } catch {
    failures.push("Database checks failed. Verify DATABASE_URL and run npm run db:deploy.");
  }

  if (failures.length) {
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Preflight passed. Stripe is in ${paymentMode().live ? "live" : "test"} mode.`);
}

main().finally(() => db.$disconnect());
