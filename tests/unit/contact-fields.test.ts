import { expect, it } from "vitest";
import { countryCode, personName, phoneNumber, postalCode } from "@/lib/contact-fields";

it("accepts real contact details from different countries", () => {
  for (const p of ["", "+1 (415) 555-0199", "0300-1234567", "+92 300 1234567", "555.123.4567 ext. 12"]) expect(phoneNumber.safeParse(p).success, p).toBe(true);
  for (const p of ["97201", "97201-1234", "SW1A 1AA", "K1A 0B1", "54000"]) expect(postalCode.safeParse(p).success, p).toBe(true);
  expect(countryCode.parse(" pk ")).toBe("PK");
});

it("rejects junk with readable messages", () => {
  for (const p of ["abc", "123", "+++"]) expect(phoneNumber.safeParse(p).success, p).toBe(false);
  expect(postalCode.safeParse("!!!").error?.issues[0].message).toBe("Enter a valid postal code");
  for (const c of ["ZZ", "12", "XX"]) expect(countryCode.safeParse(c).success, c).toBe(false);
  expect(personName.safeParse("").error?.issues[0].message).toBe("Enter your name");
});
