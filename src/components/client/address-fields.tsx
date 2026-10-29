"use client";

import { Field } from "@/components/ui";

export type AddressInput = { fullName: string; line1: string; line2: string; city: string; region: string; postalCode: string; country: string; phone: string };
export const emptyAddress = (name = ""): AddressInput => ({ fullName: name, line1: "", line2: "", city: "", region: "", postalCode: "", country: "US", phone: "" });

export function AddressFields({ value, onChange, errors, prefix = "" }: { value: AddressInput; onChange: (v: AddressInput) => void; errors: Record<string, string>; prefix?: string }) {
  const f = (k: keyof AddressInput) => ({
    id: `addr-${k}`,
    className: "input",
    value: value[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value }),
    "aria-invalid": !!errors[`${prefix}${k}`] || undefined,
  });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><Field label="Full name" htmlFor="addr-fullName" error={errors[`${prefix}fullName`]} required><input {...f("fullName")} autoComplete="name" required /></Field></div>
      <div className="sm:col-span-2"><Field label="Street address" htmlFor="addr-line1" error={errors[`${prefix}line1`]} required><input {...f("line1")} autoComplete="address-line1" required /></Field></div>
      <div className="sm:col-span-2"><Field label="Apartment, suite (optional)" htmlFor="addr-line2" error={errors[`${prefix}line2`]}><input {...f("line2")} autoComplete="address-line2" /></Field></div>
      <Field label="City" htmlFor="addr-city" error={errors[`${prefix}city`]} required><input {...f("city")} autoComplete="address-level2" required /></Field>
      <Field label="State / region" htmlFor="addr-region" error={errors[`${prefix}region`]} required><input {...f("region")} autoComplete="address-level1" required /></Field>
      <Field label="Postal code" htmlFor="addr-postalCode" error={errors[`${prefix}postalCode`]} required><input {...f("postalCode")} autoComplete="postal-code" required /></Field>
      <Field label="Country (2-letter code)" htmlFor="addr-country" error={errors[`${prefix}country`]} required><input {...f("country")} autoComplete="country" maxLength={2} required /></Field>
      <div className="sm:col-span-2"><Field label="Phone (optional)" htmlFor="addr-phone" error={errors[`${prefix}phone`]}><input {...f("phone")} type="tel" autoComplete="tel" /></Field></div>
    </div>
  );
}

export function cleanAddress(a: AddressInput) {
  return { ...a, line2: a.line2.trim() || null, phone: a.phone.trim() || null, country: a.country.trim().toUpperCase() };
}
