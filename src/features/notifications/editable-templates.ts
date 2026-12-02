import { z } from "zod";
import { TEMPLATES, type TemplateName } from "./templates";
import { formatMoney } from "@/lib/money";
export type EditableEmail = { subject: string; body: string };
const markers = new Proxy({} as Record<string, string | number>, {
  get: (_, key) =>
    key === "currency"
      ? "USD"
      : key === "total" || key === "amount"
        ? 0
        : `{{${String(key)}}}`,
});
export const EMAIL_DEFAULTS = Object.fromEntries(
  Object.entries(TEMPLATES).map(([key, fn]) => {
    const message = fn(markers);
    const amountKey =
      key === "order.confirmed" ? "totalFormatted" : "amountFormatted";
    return [
      key,
      {
        subject: message.subject,
        body: message.body.replaceAll("$0.00", `{{${amountKey}}}`),
      },
    ];
  }),
) as Record<TemplateName, EditableEmail>;
export function templateVariables(name: string) {
  const d = EMAIL_DEFAULTS[name as TemplateName];
  return [
    ...new Set(
      Array.from(
        ((d?.subject || "") + " " + (d?.body || "")).matchAll(/{{(\w+)}}/g),
        (m) => m[1],
      ),
    ),
  ];
}
export function emailTemplateSchema(name: string) {
  const allowed = templateVariables(name);
  return z
    .object({
      subject: z
        .string()
        .trim()
        .min(1)
        .max(190)
        .regex(/^[^\r\n]+$/),
      body: z.string().trim().min(10).max(12000),
    })
    .strict()
    .superRefine((d, ctx) => {
      for (const token of (d.subject + " " + d.body).matchAll(/{{(.*?)}}/g))
        if (!allowed.includes(token[1]))
          ctx.addIssue({
            code: "custom",
            path: ["body"],
            message: `Unknown variable: ${token[1]}`,
          });
      for (const token of allowed.filter(
        (v) => v === "url" || v === "number" || v.endsWith("Formatted"),
      ))
        if (!(d.subject + " " + d.body).includes(`{{${token}}}`))
          ctx.addIssue({
            code: "custom",
            path: ["body"],
            message: `Keep required variable {{${token}}}`,
          });
    });
}
export function renderEditableEmail(
  template: EditableEmail,
  data: Record<string, string | number | null | undefined>,
): EditableEmail {
  const values = {
    ...data,
    totalFormatted: formatMoney(
      Number(data.total ?? 0),
      String(data.currency ?? "USD"),
    ),
    amountFormatted: formatMoney(
      Number(data.amount ?? 0),
      String(data.currency ?? "USD"),
    ),
  };
  const render = (s: string) =>
    s.replace(/{{(\w+)}}/g, (_, key) =>
      String(values[key as keyof typeof values] ?? ""),
    );
  return {
    subject: Array.from(render(template.subject).replace(/[\r\n]/g, " "))
      .slice(0, 190)
      .join(""),
    body: render(template.body),
  };
}
