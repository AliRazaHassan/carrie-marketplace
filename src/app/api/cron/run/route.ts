import { api } from "@/lib/http";
import { safeEqual } from "@/lib/auth/tokens";
import { AppError } from "@/lib/errors";
import { runJobs } from "@/features/jobs/run";

export const POST = api(
  async ({ req }) => {
    const secret = process.env.CRON_SECRET;
    const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!secret || !given || !safeEqual(secret, given)) throw new AppError("UNAUTHENTICATED", "Invalid cron credentials");
    return runJobs();
  },
  { allowCrossOrigin: true },
);
