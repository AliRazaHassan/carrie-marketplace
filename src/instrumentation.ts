export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startConnectScheduler } = await import("./features/payouts/connect-scheduler");
    startConnectScheduler();
  }
}
