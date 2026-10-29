type Level = "debug" | "info" | "warn" | "error";

const REDACT = /(password|token|secret|authorization|cookie|card|apiKey)/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, REDACT.test(k) ? "[redacted]" : redact(v, depth + 1)]));
}

function log(level: Level, event: string, data: Record<string, unknown> = {}) {
  if (process.env.NODE_ENV === "test" && level === "debug") return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...(redact(data) as object) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else if (process.env.NODE_ENV !== "test" || process.env.LOG_IN_TESTS) console.log(line);
}

export const logger = {
  debug: (e: string, d?: Record<string, unknown>) => log("debug", e, d),
  info: (e: string, d?: Record<string, unknown>) => log("info", e, d),
  warn: (e: string, d?: Record<string, unknown>) => log("warn", e, d),
  error: (e: string, d?: Record<string, unknown>) => log("error", e, d),
};
