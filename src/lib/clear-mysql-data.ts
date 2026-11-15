import { db } from "@/lib/db";

/** Used only by the guarded demo seeder and integration fixtures. */
export async function clearMysqlData() {
  await db.$transaction(async (tx) => {
    const tables = await tx.$queryRaw<{ name: string }[]>`
      SELECT TABLE_NAME AS name FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' AND TABLE_NAME <> '_prisma_migrations'`;
    await tx.$executeRaw`SET FOREIGN_KEY_CHECKS = 0`;
    try {
      for (const { name } of tables) {
        const identifier = name.replaceAll("`", "``");
        await tx.$executeRawUnsafe(`DELETE FROM \`${identifier}\``);
      }
    } finally {
      await tx.$executeRaw`SET FOREIGN_KEY_CHECKS = 1`;
    }
  }, { timeout: 60_000 });
}
