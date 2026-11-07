import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { discoverySourceStatuses, listDiscoveryJobs, placesSearchSchema, startPlacesDiscovery } from "@/features/vendor-acquisition/discovery";

export const GET = api(async ({ actor }) => ({
  sources: discoverySourceStatuses(),
  jobs: await listDiscoveryJobs(actor),
}));

export const POST = api(async ({ actor, req }) => {
  // Accept either nested { source, query } or flat Places fields from JsonForm.
  const raw = await parseJson(
    req,
    z.union([
      z.object({ source: z.literal("GOOGLE_PLACES"), query: placesSearchSchema }),
      placesSearchSchema.extend({ source: z.literal("GOOGLE_PLACES").optional() }),
    ]),
  );
  const query = "query" in raw ? raw.query : raw;
  return { job: await startPlacesDiscovery(actor, query) };
});
