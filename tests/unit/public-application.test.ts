import { expect, it } from "vitest";
import { publicApplicationSchema } from "@/features/vendor-acquisition/campaigns";

const valid = { businessName: "Mat Co", contactName: "Ada", contactEmail: "ada@example.com", productSummary: "Handmade yoga mats and blocks for home practice.", privacyAccepted: true as const };
const message = (extra: object) => publicApplicationSchema.safeParse({ ...valid, ...extra }).error?.issues[0].message;

it("accepts an application with only the required fields, and real contact details", () => {
  expect(publicApplicationSchema.safeParse(valid).success).toBe(true);
  expect(publicApplicationSchema.parse({ ...valid, country: "us", contactPhone: "+1 (415) 555-0199" }).country).toBe("US");
});

it("rejects junk with readable messages", () => {
  expect(message({ contactPhone: "abc" })).toBe("Enter a valid phone number");
  expect(message({ country: "ZZ" })).toBe("Enter a valid 2-letter country code, e.g. US");
  expect(message({ country: "U" })).toBe("Use a 2-letter country code");
  expect(message({ businessName: "" })).toBe("Enter your business name");
});
