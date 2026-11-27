import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { z } from "zod";
import { parseJson } from "@/lib/http";

const req = (body: string) => new NextRequest("https://example.com/api/test", { method: "POST", body });
it("bounds bytes, depth and collection complexity before validation", async () => {
  await expect(parseJson(req(JSON.stringify({ name: "Ada" })), z.object({ name: z.string() }))).resolves.toEqual({ name: "Ada" });
  await expect(parseJson(req(JSON.stringify("a".repeat(262144))), z.unknown())).rejects.toThrow("too large");
  await expect(parseJson(req("[".repeat(34) + "0" + "]".repeat(34)), z.unknown())).rejects.toThrow("too complex");
  await expect(parseJson(req(JSON.stringify(Array(5001).fill(0))), z.unknown())).rejects.toThrow("too complex");
  await expect(parseJson(req("invalid"), z.unknown())).rejects.toThrow("valid JSON");
});
