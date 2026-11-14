import "dotenv/config";
import { audit } from "@/lib/audit";
import { emailSchema } from "@/features/auth/service";
import { hashPassword } from "@/lib/auth/password";
import { db, serializable } from "@/lib/db";

async function main() {
  const email = emailSchema.parse(process.env.BOOTSTRAP_ADMIN_EMAIL);
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "";
  if (password.length < 20 || Buffer.byteLength(password) > 72) {
    throw new Error("BOOTSTRAP_ADMIN_PASSWORD must be at least 20 characters and at most 72 bytes.");
  }

  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  if (!name || name.length > 80) throw new Error("Set BOOTSTRAP_ADMIN_NAME to a name of up to 80 characters.");
  const passwordHash = await hashPassword(password);
  const created = await serializable(async (tx) => {
    const admins = await tx.user.count({ where: { role: "ADMIN" } });
    if (admins) {
      const same = await tx.user.findUnique({ where: { email }, select: { role: true, status: true } });
      if (same?.role === "ADMIN" && same.status === "ACTIVE") return false;
      throw new Error("This database already has an administrator. Create additional access through the normal admin workflow.");
    }
    const user = await tx.user.create({ data: { email, name, passwordHash, role: "ADMIN" } });
    await audit(tx, null, "user.admin_bootstrapped", "User", user.id);
    return true;
  });

  console.log(created ? "First administrator created." : "The requested administrator already exists.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Admin setup failed.");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
