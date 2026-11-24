import "dotenv/config";
import { SmtpProvider } from "../src/lib/email/smtp";

async function main() {
  if (process.env.EMAIL_PROVIDER !== "smtp") throw new Error("Set EMAIL_PROVIDER=smtp before verifying SMTP.");
  await new SmtpProvider().verify();
  console.log("SMTP connection, TLS and authentication verified. No email was sent.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "SMTP verification failed");
  process.exitCode = 1;
});
