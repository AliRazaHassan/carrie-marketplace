import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { sectionUpdateSchema, updateHomepageSection } from "@/features/homepage-builder/service";

export const PATCH = api<{ id: string }>(async ({ actor, params, req }) => {
  const input = await parseJson(req, sectionUpdateSchema);
  const section = await updateHomepageSection(actor, params.id, input);
  return NextResponse.json({ section });
});
