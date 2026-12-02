import { z } from "zod";
import {
  createSectionSchema,
  createHomepageSection,
} from "@/features/homepage-builder/service";
import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import {
  listHomepageSections,
  publishHomepage,
  reorderHomepageSections,
  reorderSchema,
} from "@/features/homepage-builder/service";

export const GET = api(async ({ actor }) => {
  const { requireAdmin } = await import("@/lib/auth/actor");
  requireAdmin(actor);
  const sections = await listHomepageSections();
  return NextResponse.json({ sections });
});

export const PUT = api(async ({ actor, req }) => {
  const input = await parseJson(req, reorderSchema);
  await reorderHomepageSections(actor, input);
  return NextResponse.json({ ok: true });
});

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(
    req,
    z.union([
      createSectionSchema.extend({ action: z.literal("create") }),
      z.object({ action: z.literal("publish").optional() }),
    ]),
  );
  if (body.action === "create")
    return { section: await createHomepageSection(actor, body) };
  const result = await publishHomepage(actor);
  return NextResponse.json(result);
});
