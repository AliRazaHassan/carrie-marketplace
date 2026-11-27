import { runConnectJobs } from "./connect-service";
import { logger } from "@/lib/logger";

let timer: ReturnType<typeof setInterval> | undefined;
let running = false;
export function startConnectScheduler() {
  if (timer || process.env.NODE_ENV === "test" || process.env.NEXT_PHASE === "phase-production-build" || process.env.STRIPE_CONNECT_ENABLED !== "true") return;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await runConnectJobs(); }
    catch { logger.warn("connect_scheduler_deferred", { message: "Stripe vendor payout reconciliation needs attention" }); }
    finally { running = false; }
  };
  timer = setInterval(() => { void tick(); }, 60000);
  timer.unref();
  void tick();
}
