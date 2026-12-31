import { NextResponse } from "next/server";
import { validSignature, safeEqual, parseEvents } from "@/lib/whatsapp/protocol";
import { persistEvent, whatsappConfig } from "@/features/vendor-acquisition/whatsapp";
export const runtime="nodejs";
export async function GET(req: Request) {
  const token=process.env.WHATSAPP_VERIFY_TOKEN?.trim(), q=new URL(req.url).searchParams;
  const challenge=q.get("hub.challenge");
  if(!token || q.get("hub.mode")!=="subscribe" || !safeEqual(q.get("hub.verify_token")||"",token) || !challenge || challenge.length>200) return new Response("Forbidden",{status:403});
  return new Response(challenge,{headers:{"Content-Type":"text/plain"}});
}
export async function POST(req: Request) {
  const secret=process.env.WHATSAPP_APP_SECRET?.trim(), cfg=whatsappConfig();
  if(!secret || !cfg.waba || !cfg.phoneNumberId) return NextResponse.json({error:"Not configured"},{status:503});
  let raw:Buffer;
  try {
    const reader=req.body?.getReader(); if(!reader) throw new Error();
    const parts:Uint8Array[]=[]; let size=0;
    try {for(;;){const {done,value}=await reader.read(); if(done) break; size+=value.byteLength; if(size>256000) return new Response("Payload too large",{status:413}); parts.push(value);}}
    finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
    raw=Buffer.concat(parts);
  }catch{return new Response("Invalid request",{status:400});}
  if(!validSignature(raw,req.headers.get("x-hub-signature-256"),secret)) return new Response("Invalid signature",{status:401});
  let input:unknown;
  try{input=JSON.parse(raw.toString("utf8"));}catch{return new Response("Invalid JSON",{status:400});}
  try{const events=parseEvents(input,cfg.waba,cfg.phoneNumberId);for(const event of events) await persistEvent(event);return NextResponse.json({ok:true});}
  catch{return NextResponse.json({error:"Event persistence failed; retry"},{status:503});}
}
