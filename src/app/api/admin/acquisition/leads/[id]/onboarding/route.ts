import { api, parseJson } from "@/lib/http";
import { checklistUpdateSchema, getOnboarding, updateOnboardingStep } from "@/features/vendor-acquisition/onboarding";

export const GET = api<{ id: string }>(async ({ actor, params }) => getOnboarding(actor, params.id));

export const POST = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, checklistUpdateSchema);
  return { onboarding: await updateOnboardingStep(actor, params.id, body) };
});
