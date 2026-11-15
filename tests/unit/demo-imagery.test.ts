import { describe, expect, it } from "vitest";
import { photoFor } from "@/lib/demo-imagery";

describe("demo catalog photography", () => {
  it.each([
    ["Neck & Shoulder Massager", "/demo/neck-massager.jpg"],
    ["Fitness Equipment", "/demo/fitness.jpg"],
    ["Wellness Essentials", "/demo/wellness.jpg"],
    ["Lotus Breath shop banner", "/demo/lotus-banner.jpg"],
  ])("selects the corresponding local photo for %s", (label, image) => {
    expect(photoFor(label)).toBe(image);
  });
});
