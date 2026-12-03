import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/integration-runtime", () => ({ managedIntegration: vi.fn() }));
import { managedIntegration } from "@/lib/integration-runtime";
import { automaticEmailDeliveryEnabled } from "@/lib/email";

beforeEach(() => {
  vi.mocked(managedIntegration).mockResolvedValue(null);
  vi.stubEnv("EMAIL_PROVIDER", "smtp");
  vi.stubEnv("SMTP_HOST", "mail.shop.example");
  vi.stubEnv("SMTP_USER", "care@shop.example");
  vi.stubEnv("SMTP_PASS", "unit-only");
  vi.stubEnv("SMTP_PORT", "465");
  vi.stubEnv("SMTP_SECURE", "true");
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

it("automatically dispatches a configured environment-only SMTP outbox", async () => {
  expect(await automaticEmailDeliveryEnabled()).toBe(true);
});
it("keeps incomplete SMTP configuration deferred", async () => {
  vi.stubEnv("SMTP_PASS", "");
  expect(await automaticEmailDeliveryEnabled()).toBe(false);
});
it("does not dispatch log-only notifications", async () => {
  vi.stubEnv("EMAIL_PROVIDER", "log");
  expect(await automaticEmailDeliveryEnabled()).toBe(false);
});
it.each([
  [true, true, true],
  [true, false, false],
  [false, true, false],
  [false, false, false],
  [true, undefined, false],
])("respects managed enabled=%s autoSend=%s", async (enabled, autoSend, expected) => {
  vi.mocked(managedIntegration).mockResolvedValue({ enabled, config: { managed: true, autoSend }, secrets: {} });
  expect(await automaticEmailDeliveryEnabled()).toBe(expected);
});
it("does not bypass unreadable managed settings with environment credentials", async () => {
  vi.mocked(managedIntegration).mockRejectedValue(new Error("Settings unavailable"));
  await expect(automaticEmailDeliveryEnabled()).rejects.toThrow("Settings unavailable");
});
