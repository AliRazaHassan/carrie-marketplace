import { afterEach, expect, it, vi } from "vitest";
import { safeFetchText } from "@/lib/net/safe-fetch";

const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });
afterEach(() => vi.unstubAllGlobals());

it("refuses a public page that redirects to a private address", async () => {
  const fetchMock = vi.fn().mockResolvedValue(redirect("http://169.254.169.254/latest/meta-data"));
  vi.stubGlobal("fetch", fetchMock);
  await expect(safeFetchText("http://93.184.216.34/")).rejects.toMatchObject({ message: expect.stringContaining("Private network") });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("follows public redirects, including relative ones, and reports the final URL", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(redirect("/shop")).mockResolvedValueOnce(new Response("hello", { headers: { "content-type": "text/html" } })));
  await expect(safeFetchText("http://93.184.216.34/")).resolves.toMatchObject({ status: 200, text: "hello", finalUrl: "http://93.184.216.34/shop" });
});

it("stops redirect loops", async () => {
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => redirect("/again")));
  await expect(safeFetchText("http://93.184.216.34/")).rejects.toMatchObject({ message: "Too many redirects" });
});
