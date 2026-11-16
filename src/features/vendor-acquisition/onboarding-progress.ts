export type OnboardingProgressStep<K extends string = string> = { key: K; requiredForActivation: boolean };
export type OnboardingChecklistItem = { key: string; done: boolean };

export function getRequiredOnboardingProgress(
  steps: OnboardingProgressStep[],
  checklist: OnboardingChecklistItem[],
) {
  const required = steps.filter((step) => step.requiredForActivation);
  const done = required.filter((step) => checklist.some((item) => item.key === step.key && item.done)).length;
  return {
    done,
    total: required.length,
    percent: required.length === 0 ? 0 : Math.round((done / required.length) * 100),
  };
}

export function getNextRequiredOnboardingStep<K extends string>(
  steps: OnboardingProgressStep<K>[],
  checklist: OnboardingChecklistItem[],
  activationStepKey: K,
): K {
  return steps.find(
    (step) =>
      step.requiredForActivation &&
      step.key !== activationStepKey &&
      !checklist.some((item) => item.key === step.key && item.done),
  )?.key ?? activationStepKey;
}
