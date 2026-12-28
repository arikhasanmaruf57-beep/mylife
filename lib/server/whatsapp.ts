// WhatsApp Cloud API resmi: verifikasi signature, deduplikasi, pesan masuk/keluar, jendela 24 jam.
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import type { User } from "./auth";
import { chat, resolve } from "./ai";

export const waReady = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

export function validSignature(raw: string, header: string | null, secret = process.env.WHATSAPP_APP_SECRET) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw, "utf8").digest("hex"));
  const got = Buffer.from(header.slice(7));
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export async function send(userId: string, to: string, text: string) {
  const sql = db();
  const [last] = await sql`select 1 from wa_messages where user_id = ${userId} and direction = 'in' and created_at > now() - interval '24 hours' limit 1`;
  const template = process.env.WHATSAPP_TEMPLATE_NAME;
  const log = (status: string, error = "", waId: string | null = null) =>
    sql`insert into wa_messages (user_id, wa_id, direction, body, status, error) values (${userId}, ${waId}, 'out', ${text}, ${status}, ${error})`;
  if (!waReady()) { await log("failed", "WhatsApp belum dikonfigurasi"); return false; }
  // Di luar jendela layanan 24 jam, hanya template yang disetujui Meta yang boleh dikirim.
  if (!last && !template) { await log("failed", "Di luar jendela 24 jam dan template belum diatur"); return false; }
  const payload = last
    ? { type: "text", text: { body: text.slice(0, 4000) } }
    : { type: "template", template: { name: template, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "id" },
        components: [{ type: "body", parameters: [{ type: "text", text: text.replace(/\s+/g, " ").slice(0, 1000) }] }] } };
  try {
    const base = process.env.WHATSAPP_BASE_URL || "https://graph.facebook.com";
    const res = await fetch(`${base}/${process.env.WHATSAPP_API_VERSION || "v23.0"}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to, ...payload }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { await log("failed", data.error?.message ?? `HTTP ${res.status}`); return false; }
    await log("accepted", "", data.messages?.[0]?.id ?? null);
    return true;
  } catch {
    await log("failed", "Tidak dapat menghubungi WhatsApp");
    return false;
  }
}

export type Incoming = { userId: string; from: string; text: string };

// Simpan dulu (deduplikasi lewat wa_id unik); kembalikan hanya pesan yang benar-benar baru.
export async function ingest(payload: any): Promise<Incoming[]> {
  const sql = db(), fresh: Incoming[] = [];
  for (const entry of payload.entry ?? [])
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {};
      for (const s of v.statuses ?? [])
        await sql`update wa_messages set status = ${String(s.status)}, error = ${String(s.errors?.[0]?.title ?? "")}
          where wa_id = ${String(s.id)} and direction = 'out' and status <> 'read'`;
      for (const m of v.messages ?? []) {
        const [u] = await sql`select id from users where whatsapp_number = ${String(m.from)}`;
        if (!u) continue; // nomor tak terdaftar diabaikan, tidak pernah mendapat akses data
        const text = m.type === "text" ? String(m.text?.body ?? "").slice(0, 2000) : "";
        const rows = await sql`insert into wa_messages (user_id, wa_id, direction, body, status)
          values (${u.id}, ${String(m.id)}, 'in', ${text || `[${m.type}]`}, 'received') on conflict (wa_id) do nothing returning id`;
        if (rows.length) fresh.push({ userId: u.id, from: String(m.from), text });
      }
    }
  return fresh;
}

export async function handle(msg: Incoming) {
  const [user] = await db()`select * from users where id = ${msg.userId}`;
  const u = user as unknown as User;
  let reply: string;
  try {
    const word = msg.text.trim().toLowerCase();
    if (!msg.text) reply = "Saat ini saya hanya memahami pesan teks.";
    else if (["ya", "batal"].includes(word)) {
      const pending = await db()`select id from ai_actions where user_id = ${u.id} and channel = 'whatsapp' and status = 'pending'
        and created_at > now() - interval '1 day' order by created_at`;
      if (!pending.length) reply = "Tidak ada usulan yang menunggu konfirmasi.";
      else {
        const results = [];
        for (const p of pending) results.push((await resolve(u, p.id, word === "ya")).message);
        reply = results.join("\n");
      }
    } else {
      // Usulan lama dibatalkan agar "YA" selalu merujuk ke pesan terakhir.
      await db()`update ai_actions set status = 'cancelled' where user_id = ${u.id} and channel = 'whatsapp' and status = 'pending'`;
      const r = await chat(u, msg.text, "whatsapp");
      reply = r.actions.length
        ? `${r.actions.map((a) => `• ${a.summary}`).join("\n")}\n\nBalas YA untuk menyimpan atau BATAL.`
        : r.reply;
    }
  } catch (e) {
    reply = `Gagal memproses: ${e instanceof Error && "status" in e ? e.message : "terjadi kesalahan"}. Tidak ada data yang disimpan.`;
  }
  await send(u.id, msg.from, reply);
}
