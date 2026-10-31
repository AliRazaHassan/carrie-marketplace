if (!process.env.NODE_ENV) {
  Object.defineProperty(process.env, "NODE_ENV", { value: "test", writable: true });
}
process.env.DATABASE_URL ??= "postgresql://acquisition:acquisition_dev@localhost:54329/vendor_acquisition";
process.env.SESSION_SECRET ??= "test-session-secret-at-least-32-chars-long!!";
process.env.APP_URL ??= "http://localhost:3000";
process.env.AI_PROVIDER ??= "none";
process.env.EMAIL_PROVIDER ??= "log";
