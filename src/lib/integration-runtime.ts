import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/secrets";
import { AppError } from "@/lib/errors";

/** Legacy/seed settings keep the deployed environment until an admin explicitly saves management settings. */
export async function managedIntegration(provider: string) {
  const row = await db.integrationSetting.findUnique({ where: { provider } });
  const config = row?.publicConfig as Record<string, unknown> | undefined;
  if (!row || config?.managed !== true) return null;
  let secrets: Record<string, string> = {};
  if (row.secretCiphertext && row.secretNonce) {
    try { secrets = JSON.parse(decryptSecret(row.secretCiphertext, row.secretNonce)); }
    catch { throw new AppError("INTEGRATION_UNAVAILABLE", "Integration credentials need to be saved again by an administrator"); }
  }
  return { enabled: row.enabled && row.status === "CONNECTED", config, secrets };
}
