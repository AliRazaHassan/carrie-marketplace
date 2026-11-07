import type { Prisma } from "@prisma/client";

/** Prisma MySQL stores string lists as Json; normalize reads to string[]. */
export function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function toJsonArray(values: string[]): Prisma.InputJsonValue {
  return values;
}
