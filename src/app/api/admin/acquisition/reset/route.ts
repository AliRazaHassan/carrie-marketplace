import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError } from "@/lib/errors";

const confirmation = "CLEAR ALL ACQUISITION DATA";

export const POST = api(async ({ actor, req, ip }) => {
  const admin = requireAdmin(actor);
  const body = await parseJson(req, z.object({ confirmation: z.literal(confirmation) }));
  if (body.confirmation !== confirmation) {
    throw new AppError("VALIDATION_FAILED", "Confirmation text does not match.");
  }

  const deleted = await db.$transaction(async (tx) => {
    const counts = {
      inboundMessages: (await tx.inboundMessage.deleteMany()).count,
      applications: (await tx.sellerApplication.deleteMany()).count,
      referrals: (await tx.vendorReferral.deleteMany()).count,
      invites: (await tx.vendorInvite.deleteMany()).count,
      catalogImports: (await tx.catalogImport.deleteMany()).count,
      discoveryJobs: (await tx.discoveryJob.deleteMany()).count,
      agentActionLogs: (await tx.agentActionLog.deleteMany()).count,
      agentJobs: (await tx.agentJob.deleteMany()).count,
      leads: (await tx.vendorLead.deleteMany()).count,
    };
    await audit(tx, admin, "acquisition.data_cleared", "AcquisitionWorkspace", "all", counts, ip);
    return counts;
  });

  return { ok: true, deleted };
});
