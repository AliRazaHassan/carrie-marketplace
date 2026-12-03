import { runConnectJobs } from "./connect-service";
import { logger } from "@/lib/logger";
import { automaticEmailDeliveryEnabled } from "@/lib/email";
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
      if (await automaticEmailDeliveryEnabled()) {
        const result = await deliverPending(25, true);
        if (result.sent || result.failed || result.deferred) {
          logger.info("notification_delivery_batch", result);
        }
      }
    } catch { logger.warn("notification_scheduler_deferred", { message: "Email settings or delivery need attention" }); }
    finally { running = false; }
  };
  timer = setInterval(() => { void tick(); }, 60000);
  timer.unref();
  void tick();
}
