/** Render's long-running Node host can run maintenance without a separate cron service. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.RUN_MAINTENANCE_JOBS === "true" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startMaintenanceJobs } = await import("@/features/jobs/loop");
    startMaintenanceJobs();
  }
}
