import { api } from "@/lib/http";
import { analyzeLeadIntelligence } from "@/features/vendor-acquisition/intelligence";

export const POST = api<{ id: string }>(async ({ actor, params }) => analyzeLeadIntelligence(actor, params.id));
