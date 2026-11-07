import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { createHeroSlide, heroSlideSchema, listHeroSlides } from "@/features/homepage-builder/service";
import { requireAdmin } from "@/lib/auth/actor";

export const GET = api(async ({ actor }) => {
  requireAdmin(actor);
  const slides = await listHeroSlides(true);
  return NextResponse.json({ slides });
});

export const POST = api(async ({ actor, req }) => {
  const input = await parseJson(req, heroSlideSchema);
  const slide = await createHeroSlide(actor, input);
  return NextResponse.json({ slide });
});
