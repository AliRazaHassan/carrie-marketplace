type Level = "info" | "warn" | "error";

function log(level: Level, event: string, extra: Record<string, unknown> = {}) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...extra });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (event: string, extra?: Record<string, unknown>) => log("info", event, extra),
  warn: (event: string, extra?: Record<string, unknown>) => log("warn", event, extra),
  error: (event: string, extra?: Record<string, unknown>) => log("error", event, extra),
};
