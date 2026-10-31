import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { deleteHeroSlide, heroSlideSchema, updateHeroSlide } from "@/features/homepage-builder/service";

export const PATCH = api<{ id: string }>(async ({ actor, params, req }) => {
  const input = await parseJson(req, heroSlideSchema);
  const slide = await updateHeroSlide(actor, params.id, input);
  return NextResponse.json({ slide });
});

export const DELETE = api<{ id: string }>(async ({ actor, params }) => {
  await deleteHeroSlide(actor, params.id);
  return NextResponse.json({ ok: true });
});
