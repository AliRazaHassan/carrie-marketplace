import { describe, expect, it } from "vitest";
import { sniffChatAttachment, sniffImage } from "@/lib/storage";

describe("sniffChatAttachment", () => {
  it("accepts JPEG magic bytes", () => {
    const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x00]);
    expect(sniffChatAttachment(buf, "photo.jpg")?.mime).toBe("image/jpeg");
  });

  it("accepts PDF magic bytes", () => {
    const buf = Buffer.from("%PDF-1.4\n%âãÏÓ\n");
    expect(sniffChatAttachment(buf, "invoice.pdf")?.ext).toBe("pdf");
  });

  it("accepts plain UTF-8 text", () => {
    const buf = Buffer.from("Hello support — order #123\n", "utf8");
    expect(sniffChatAttachment(buf, "note.txt")?.ext).toBe("txt");
  });

  it("rejects executable-looking binary as txt", () => {
    const buf = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    expect(sniffChatAttachment(buf, "payload.txt")).toBeNull();
  });

  it("rejects files without recognized signatures", () => {
    const buf = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c]);
    expect(sniffChatAttachment(buf, "mystery.bin")).toBeNull();
  });

  it("sniffImage still rejects PDF", () => {
    const buf = Buffer.from("%PDF-1.4\nrest");
    expect(sniffImage(buf)).toBeNull();
  });
});
