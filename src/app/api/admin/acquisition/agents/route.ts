import { api, parseJson } from "@/lib/http";
import { enqueueAgentJob, enqueueSchema, listAgentActions, listAgentJobs } from "@/features/vendor-acquisition/agents";

export const GET = api(async ({ actor }) => ({
  jobs: await listAgentJobs(actor),
  actions: await listAgentActions(actor, 50),
}));

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(req, enqueueSchema);
  return { job: await enqueueAgentJob(actor, body) };
});
