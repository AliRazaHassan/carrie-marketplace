import { api, parseJson } from "@/lib/http";
import { createReview, reviewSchema } from "@/features/reviews/service";

export const POST = api(async ({ req, actor }) => ({ review: await createReview(actor, await parseJson(req, reviewSchema)) }));
