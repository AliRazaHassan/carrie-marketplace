import { afterEach, describe, expect, it, vi } from "vitest";
const s3 = vi.hoisted(() => ({ send: vi.fn(), configs: [] as unknown[] }));
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class { constructor(config: unknown) { s3.configs.push(config); } send = s3.send; },
  PutObjectCommand: class { constructor(public input: unknown) {} },
  GetObjectCommand: class { constructor(public input: unknown) {} },
}));
import { readUpload, storeImage } from "@/lib/storage";

// Valid file signature plus body: storage accepts only known image types, regardless of driver.
const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0,1,2,3]);
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); s3.configs.length = 0; });
function setup() { vi.stubEnv("STORAGE_DRIVER", "s3"); vi.stubEnv("S3_BUCKET", "unit-bucket"); }

describe("durable S3 media", () => {
  it("writes validated bytes under a dedicated namespace and keeps /uploads URLs", async () => {
    setup(); s3.send.mockResolvedValue({});
    const saved = await storeImage("vendors/vendor-one", png);
    expect(saved.url).toMatch(/^\/uploads\/vendors\/vendor-one\/[A-Za-z0-9_-]+\.png$/);
    expect(s3.send.mock.calls[0][0].input).toMatchObject({ Bucket: "unit-bucket", Key: "marketplace-uploads/" + saved.url.slice("/uploads/".length), ContentType: "image/png", Body: png });
  });
  it("retrieves persisted objects through the app without making the bucket public", async () => {
    setup(); s3.send.mockResolvedValue({ Body: { transformToByteArray: async () => png } });
    expect(await readUpload(["vendors", "vendor-one", "one.png"])).toEqual({ data: png, mime: "image/png" });
    expect(s3.send.mock.calls[0][0].input.Key).toBe("marketplace-uploads/vendors/vendor-one/one.png");
  });
  it("rejects path traversal and unsupported bytes before contacting storage", async () => {
    setup();
    expect(await readUpload(["..", "one.png"])).toBeNull();
    await expect(storeImage("vendors/../private", png)).rejects.toThrow(/scope/);
    await expect(storeImage("vendors/one", Buffer.from("<svg>invalid upload</svg>"))).rejects.toThrow(/JPEG/);
    expect(s3.send).not.toHaveBeenCalled();
  });
  it("distinguishes a missing object from a storage outage", async () => {
    setup(); s3.send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } });
    expect(await readUpload(["one.png"])).toBeNull();
    s3.send.mockRejectedValueOnce(new Error("storage unavailable"));
    await expect(readUpload(["one.png"])).rejects.toThrow(/unavailable/);
  });
});
