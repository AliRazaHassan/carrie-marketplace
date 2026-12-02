import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import {
  sectionUpdateSchema,
  updateHomepageSection,
} from "@/features/homepage-builder/service";

export const PATCH = api<{ id: string }>(async ({ actor, params, req }) => {
  const input = await parseJson(req, sectionUpdateSchema);
  const section = await updateHomepageSection(actor, params.id, input);
  return NextResponse.json({ section });
});

export const DELETE = api<{ id: string }>(async ({ actor, params }) => {
  const { deleteHomepageSection } =
    await import("@/features/homepage-builder/service");
  await deleteHomepageSection(actor, params.id);
  return { ok: true };
});
