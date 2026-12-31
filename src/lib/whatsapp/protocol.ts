import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function e164(input: string): string | null {
  const normalized = input.trim().replace(/[\s().-]/g, "");
  return /^\+?[1-9]\d{7,14}$/.test(normalized) ? "+" + normalized.replace(/^\+/, "") : null;
}
export function validSignature(raw: Uint8Array, header: string | null, secret: string): boolean {
  if (!secret || !header || !/^sha256=[a-f0-9]{64}$/i.test(header)) return false;
  const actual = createHmac("sha256", secret).update(raw).digest();
  return timingSafeEqual(actual, Buffer.from(header.slice(7), "hex"));
}
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function withinWindow(last: Date | null, now = new Date()) {
  return !!last && last <= now && now.getTime() - last.getTime() < 86_400_000;
}
export function isOptOut(body: string) {
  return /^(?:please[ ,]+)?(?:stop(?: messaging me)?|unsubscribe(?: me)?|opt[ -]?out|remove me|do not contact me|don't contact me)[.!\s]*$/i.test(body.trim());
}
const ranks: Record<string, number> = { ACCEPTED:1, SENT:2, DELIVERED:3, READ:4 };
export function deliveryTransition(current: string, next: string) {
  if (current === "FAILED") return current;
  if (next === "FAILED") return current === "DELIVERED" || current === "READ" ? current : next;
  return (ranks[next] || 0) > (ranks[current] || 0) ? next : current;
}
type Incoming = {kind:"inbound"; providerId:string; recipient:string; phoneNumberId:string; body:string; messageKind:string; at:Date};
type Status = {kind:"status"; providerId:string; recipient:string; phoneNumberId:string; status:string; at:Date; key:string};
function obj(x: unknown): Record<string, unknown> {return x && typeof x === "object" && !Array.isArray(x) ? x as Record<string,unknown> : {};}
function arr(x: unknown): unknown[] { return Array.isArray(x) ? x : []; }
function at(value:unknown, now:Date) {
  if (typeof value !== "string" || !/^\d{1,12}$/.test(value)) return null;
  const d = new Date(Number(value)*1000);
  return Number.isFinite(d.getTime()) && d <= now ? d : null;
}
export function parseEvents(input:unknown, waba:string, phoneNumberId:string, now=new Date()): (Incoming|Status)[] {
  const root=obj(input), out:(Incoming|Status)[]=[];
  if (!waba || !phoneNumberId || root.object !== "whatsapp_business_account") return out;
  for (const e of arr(root.entry)) {
    const entry=obj(e); if(entry.id!==waba) continue;
    for (const c of arr(entry.changes)) {
      const change=obj(c), v=obj(change.value);
      if(change.field!=="messages" || obj(v.metadata).phone_number_id!==phoneNumberId) continue;
      for (const m of arr(v.messages)) {
        const msg=obj(m), id=msg.id, recipient=typeof msg.from==="string"?e164(msg.from):null, date=at(msg.timestamp,now);
        if(typeof id!=="string" || !id || id.length>200 || !recipient || !date) continue;
        const text=obj(msg.text).body, kind=typeof msg.type==="string"?msg.type.slice(0,40):"unknown";
        const body=kind==="text" && typeof text==="string"?text.slice(0,4096):"[Non-text message; open WhatsApp to review]";
        out.push({kind:"inbound",providerId:id,recipient,phoneNumberId,body,messageKind:kind,at:date});
      }
      for (const s of arr(v.statuses)) {
        const st=obj(s), id=st.id, recipient=typeof st.recipient_id==="string"?e164(st.recipient_id):null, date=at(st.timestamp,now);
        const status=typeof st.status==="string"?st.status.toUpperCase():"";
        if(typeof id!=="string" || !id || id.length>200 || !recipient || !date || !["SENT","DELIVERED","READ","FAILED"].includes(status)) continue;
        const key=createHash("sha256").update(JSON.stringify([phoneNumberId,id,recipient,status,date.toISOString()])).digest("hex");
        out.push({kind:"status",providerId:id,recipient,phoneNumberId,status,at:date,key});
      }
    }
  }
  return out;
}
