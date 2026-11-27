import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError, type z, type ZodTypeAny } from "zod";
import type { Actor } from "@/lib/auth/actor";
import { resolveSession, SESSION_COOKIE } from "@/lib/auth/sessions";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

export type ApiContext<P> = {
  req: NextRequest;
  params: P;
  actor: Actor | null;
  ip: string;
};

type Options = {
  /** Skip the same-origin check (only for signed webhooks). */
  allowCrossOrigin?: boolean;
};

export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim().slice(0, 64);
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** CSRF defence: mutating cookie-authenticated requests must come from our own origin. */
function assertSameOrigin(req: NextRequest) {
  if (!MUTATING.has(req.method)) return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin) {
    const site = req.headers.get("sec-fetch-site");
    if (site && site !== "same-origin" && site !== "none") throw new AppError("FORBIDDEN", "Cross-site request blocked");
    return;
  }
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError("FORBIDDEN", "Invalid request origin");
  }
  if (originHost !== host) throw new AppError("FORBIDDEN", "Cross-site request blocked");
}

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json({ error: { code: err.code, message: err.message, details: err.details ?? null } }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: err.issues[0]?.message ?? "Invalid input",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 422 },
    );
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not found", details: null } }, { status: 404 });
  }
  logger.error("unhandled_api_error", { err: err instanceof Error ? { message: err.message, stack: err.stack } : String(err) });
  return NextResponse.json({ error: { code: "INTERNAL", message: "Something went wrong. Please try again.", details: null } }, { status: 500 });
}

export function api<P = Record<string, string>>(
  fn: (ctx: ApiContext<P>) => Promise<Response | unknown>,
  opts: Options = {},
) {
  return async (req: NextRequest, route: { params: Promise<P> }) => {
    try {
      if (!opts.allowCrossOrigin) assertSameOrigin(req);
      const params = (await route?.params) ?? ({} as P);
      const actor = opts.allowCrossOrigin ? null : await resolveSession(req.cookies.get(SESSION_COOKIE)?.value);
      const result = await fn({ req, params, actor, ip: clientIp(req) });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export async function readRequestText(req: NextRequest, limit = 262144): Promise<string> {
    if (Number(req.headers.get("content-length")) > limit) throw new AppError("VALIDATION_FAILED", "Request body is too large");
    const reader = req.body?.getReader();
    if (!reader) throw new Error("Missing body");
    const decoder = new TextDecoder();
    let raw = ""; let bytes = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > limit) { await reader.cancel(); throw new AppError("VALIDATION_FAILED", "Request body is too large"); }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    raw += decoder.decode();
    return raw;
}

export async function parseJson<S extends ZodTypeAny>(req: NextRequest, schema: S): Promise<z.output<S>> {
  let body: unknown;
  try {
    // Bound bytes and structural complexity BEFORE schema validation allocates errors.
    body = JSON.parse(await readRequestText(req));
    const queue: { value: unknown; depth: number }[] = [{ value: body, depth: 0 }];
    let nodes = 0;
    while (queue.length) {
      const { value, depth } = queue.pop()!;
      if (++nodes > 5000 || depth > 32) throw new AppError("VALIDATION_FAILED", "Request structure is too complex");
      if (value && typeof value === "object") {
        const children = Object.values(value);
        if (children.length + nodes + queue.length > 5000) throw new AppError("VALIDATION_FAILED", "Request structure is too complex");
        for (const child of children) queue.push({ value: child, depth: depth + 1 });
      }
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("BAD_REQUEST", "Request body must be valid JSON");
  }
  return schema.parse(body);
}

export function parseQuery<S extends ZodTypeAny>(req: NextRequest, schema: S): z.output<S> {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams.entries()));
}

