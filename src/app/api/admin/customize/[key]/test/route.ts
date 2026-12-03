import { presentEmail } from "@/features/notifications/email-presentation";
import type { TemplateName } from "@/features/notifications/templates";
import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getConfiguredEmailProvider } from "@/lib/email";
import {
  emailTemplateSchema,
  templateVariables,
  renderEditableEmail,
  EMAIL_DEFAULTS,
} from "@/features/notifications/editable-templates";
import { getSettings } from "@/features/settings/service";
import { AppError } from "@/lib/errors";
import { appUrl } from "@/lib/env";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
export const POST = api<{ key: string }>(async ({ actor, params, req }) => {
  const admin = requireAdmin(actor);
  const name = params.key.startsWith("mail.") ? params.key.slice(5) : "";
  if (!Object.hasOwn(EMAIL_DEFAULTS, name))
    throw new AppError("NOT_FOUND", "Email template not found");
  const input = await parseJson(
    req,
    z.object({ toEmail: z.email(), data: emailTemplateSchema(name) }),
  );
  if (/@example\.(com|net|org)$|\.test$|\.local$/i.test(input.toEmail))
    throw new AppError("VALIDATION_FAILED", "Use a real test mailbox");
  await enforceRateLimit(
    `template-test:${admin.userId}`,
    5,
    3600,
    "Test email limit reached. Try again later.",
  );
  const provider = await getConfiguredEmailProvider();
  if (!provider.configured || provider.name === "log")
    throw new AppError(
      "INTEGRATION_UNAVAILABLE",
      "Configure transactional email in Integrations first",
    );
  const s = await getSettings();
  const values: Record<string, string | number> = Object.fromEntries(
    templateVariables(name).map((k) => [k, `Example ${k}`]),
  );
  Object.assign(values, {
    name: "Test shopper",
    marketplace: s.marketplaceName,
    url: `${appUrl()}/account`,
    number: "TEST-ORDER",
    currency: s.currency,
    total: 3899,
    amount: 1000,
    expiresMinutes: 60,
    status: "TEST",
    reference: "TEST-REFERENCE",
  });
  const message = renderEditableEmail(input.data, values);
  const subject = `[TEST] ${message.subject}`;
  const presentation = await presentEmail({ subject,
    text: `Template delivery test — sample information only. No order, refund or payout has been created.\n\n${message.body}`,
    template: name as TemplateName, data: values,
  });
  await provider.send({
    ...presentation,
    idempotencyKey: `template-test:${crypto.randomUUID()}`,
    to: input.toEmail,
    subject,
  });
  await audit(db, admin, "email.template_test", "SiteDocument", params.key, {
    toEmail: input.toEmail,
  });
  return {
    message:
      "Test email accepted by the delivery provider. Check your inbox and spam folder to confirm delivery.",
  };
});
