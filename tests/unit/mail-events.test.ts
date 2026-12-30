import { expect, it } from "vitest";
import { Webhook } from "svix";
import { emailAddress, explicitOptOut, freshReply, nextDeliveryStatus, verifyMailWebhook } from "@/features/vendor-acquisition/mail-events";

it("authenticates the exact raw provider webhook and rejects tampering", () => {
  const secret = "whsec_" + Buffer.from("a-synthetic-signing-key-used-in-tests").toString("base64");
  const signer = new Webhook(secret);
  const timestamp = new Date();
  const raw = JSON.stringify({ type: "email.delivered", created_at: timestamp.toISOString(), data: { email_id: "fixture", to: ["a@example.com"] } });
  const headers = { "svix-id": "msg_fixture", "svix-timestamp": String(Math.floor(timestamp.getTime()/1000)), "svix-signature": signer.sign("msg_fixture", timestamp, raw) };
  expect(verifyMailWebhook(raw, headers, secret).data.email_id).toBe("fixture");
  expect(() => verifyMailWebhook(raw.replace("delivered", "bounced"), headers, secret)).toThrow();
});
it("keeps terminal delivery events from regressing", () => {
  expect(nextDeliveryStatus("DELIVERED","ACCEPTED")).toBe("DELIVERED");
  expect(nextDeliveryStatus("BOUNCED","DELIVERED")).toBe("BOUNCED");
  expect(nextDeliveryStatus("BOUNCED","COMPLAINED")).toBe("COMPLAINED");
});
it("parses a mailbox and strips quoted message text before classifying an opt-out", () => {
  expect(emailAddress("Vendor <A@EXAMPLE.COM>")).toBe("a@example.com");
  expect(emailAddress("invalid")).toBeNull();
  expect(explicitOptOut(freshReply("Thanks, please send details.\n> Please unsubscribe."))).toBe(false);
  expect(explicitOptOut(freshReply("Please unsubscribe me.\nOn Monday we wrote:\nOld content"))).toBe(true);
  expect(explicitOptOut("How does the unsubscribe process work?")).toBe(false);
});
