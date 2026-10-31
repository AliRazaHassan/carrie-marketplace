import { getSettings } from "@/features/settings/service";

export function first(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}

export function dateFmt(d: Date, withTime = false) {
  return withTime ? d.toISOString().replace("T", " ").slice(0, 16) : d.toISOString().slice(0, 10);
}

export async function getPageSettings() {
  const s = await getSettings();
  return {
    marketplaceName: s.marketplaceName,
    supportEmail: s.supportEmail,
    payoutHoldDays: 7,
  };
}
