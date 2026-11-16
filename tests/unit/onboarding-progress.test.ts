import { describe, expect, it } from "vitest";
import { getNextRequiredOnboardingStep, getRequiredOnboardingProgress } from "@/features/vendor-acquisition/onboarding-progress";

const steps = [
  { key: "ACCOUNT_CREATED", requiredForActivation: true },
  { key: "EMAIL_VERIFIED", requiredForActivation: false },
  { key: "PAYOUT_CONFIGURED", requiredForActivation: true },
  { key: "CATALOG_IMPORTED", requiredForActivation: false },
  { key: "VENDOR_ACTIVATED", requiredForActivation: true },
];

describe("required seller onboarding progress", () => {
  it("does not count optional tasks against activation progress", () => {
    const progress = getRequiredOnboardingProgress(steps, [
      { key: "ACCOUNT_CREATED", done: true },
      { key: "EMAIL_VERIFIED", done: false },
      { key: "PAYOUT_CONFIGURED", done: true },
      { key: "CATALOG_IMPORTED", done: false },
      { key: "VENDOR_ACTIVATED", done: false },
    ]);
    expect(progress).toEqual({ done: 2, total: 3, percent: 67 });
  });

  it("keeps optional tasks from blocking the next activation step", () => {
    expect(getNextRequiredOnboardingStep(steps, [
      { key: "ACCOUNT_CREATED", done: true },
      { key: "EMAIL_VERIFIED", done: false },
      { key: "PAYOUT_CONFIGURED", done: false },
      { key: "CATALOG_IMPORTED", done: false },
      { key: "VENDOR_ACTIVATED", done: false },
    ], "VENDOR_ACTIVATED")).toBe("PAYOUT_CONFIGURED");
  });

  it("moves to activation after every prerequisite is complete", () => {
    expect(getNextRequiredOnboardingStep(steps, [
      { key: "ACCOUNT_CREATED", done: true },
      { key: "EMAIL_VERIFIED", done: false },
      { key: "PAYOUT_CONFIGURED", done: true },
      { key: "CATALOG_IMPORTED", done: false },
      { key: "VENDOR_ACTIVATED", done: false },
    ], "VENDOR_ACTIVATED")).toBe("VENDOR_ACTIVATED");
  });
});
