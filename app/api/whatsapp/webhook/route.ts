import { after } from "next/server";
import { handle, ingest, validSignature } from "@/lib/server/whatsapp";

export const maxDuration = 60;

export function GET(req: Request) {
  const q = new URL(req.url).searchParams, token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === token)
    return new Response(q.get("hub.challenge") ?? "");
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"))) return new Response("Invalid signature", { status: 401 });
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad request", { status: 400 }); }
  const fresh = await ingest(payload);
  // Balas 200 secepatnya; AI diproses setelah respons terkirim.
  after(async () => { for (const m of fresh) await handle(m).catch(console.error); });
  return new Response("OK");
}
