import { runConnectJobs } from "./connect-service";
import { logger } from "@/lib/logger";
import { managedIntegration } from "@/lib/integration-runtime";
import { deliverPending } from "@/features/notifications/service";

let timer: ReturnType<typeof setInterval> | undefined;
let running = false;
export function startConnectScheduler() {
  if (timer || process.env.NODE_ENV === "test" || (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build")) return;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      try { await runConnectJobs(); }
      catch { logger.warn("connect_scheduler_deferred", { message: "Stripe vendor payout reconciliation needs attention" }); }
      const email = await managedIntegration("email");
      if (email?.enabled && email.config.autoSend === true) await deliverPending(25, true);
    } catch { logger.warn("notification_scheduler_deferred", { message: "Email settings or delivery need attention" }); }
    finally { running = false; }
  };
  timer = setInterval(() => { void tick(); }, 60000);
  timer.unref();
  void tick();
}
