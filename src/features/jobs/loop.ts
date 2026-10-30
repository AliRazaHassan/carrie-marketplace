import { runJobs } from "./run";
import { logger } from "@/lib/logger";

const state = globalThis as unknown as { marketplaceMaintenanceTimer?: ReturnType<typeof setInterval> };

export function startMaintenanceJobs() {
  if (state.marketplaceMaintenanceTimer) return;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await runJobs(); }
    catch (err) { logger.error("maintenance_failed", { message: err instanceof Error ? err.message : String(err) }); }
    finally { running = false; }
  };
  // Each task also claims rows atomically, so several web instances remain safe.
  state.marketplaceMaintenanceTimer = setInterval(() => { void tick(); }, 60_000);
  state.marketplaceMaintenanceTimer.unref();
}
