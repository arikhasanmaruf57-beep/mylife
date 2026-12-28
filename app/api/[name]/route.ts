import { z } from "zod";
import { db } from "@/lib/server/db";
import { AppError, authed, body } from "@/lib/server/http";
import { rateLimit, verifyPassword, type User } from "@/lib/server/auth";
import * as R from "@/lib/server/resources";
import * as ai from "@/lib/server/ai";
import { agenda, dashboard, reports } from "@/lib/server/overview";
import { exportAll, restore, wipe } from "@/lib/server/backup";
import { geminiModel, geminiReady } from "@/lib/server/gemini";
import { send, waReady } from "@/lib/server/whatsapp";
import { addDays, today } from "@/lib/time";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
type Handler = (req: Request, user: User, q: URLSearchParams) => Promise<unknown>;

const csvCell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // cegah injeksi rumus di spreadsheet
  return `"${s.replace(/"/g, '""')}"`;
};

const GETS: Record<string, Handler> = {
  me: async (_r, user) => user,
  dashboard: async (_r, user) => dashboard(user),
  reports: async (_r, user, q) => reports(user, day.parse(q.get("from")), day.parse(q.get("to"))),
  agenda: async (_r, user, q) => {
    const from = day.parse(q.get("from")), to = day.parse(q.get("to"));
    if (to > addDays(from, 62)) throw new AppError("Rentang terlalu panjang.");
    return agenda(user, from, to);
  },
  search: async (_r, user, q) => {
    const term = q.get("q")?.trim();
    if (!term) return [];
    const out: { type: string; title: string; href: string }[] = [];
    for (const [resource, label, href, key] of [["tasks", "Tugas", "/tasks", "title"], ["notes", "Catatan", "/notes", "title"],
      ["events", "Jadwal", "/calendar", "title"], ["reminders", "Pengingat", "/reminders", "title"],
      ["transactions", "Transaksi", "/finance", "note"], ["goals", "Target", "/goals", "title"], ["habits", "Kebiasaan", "/goals", "name"]] as const)
      for (const row of await R.list(resource, user, new URLSearchParams({ q: term, limit: "5" })))
        out.push({ type: label, title: row[key], href: `${href}?q=${encodeURIComponent(term)}` });
    return out;
  },
  export: async (_r, user, q) => {
    if (q.get("format") === "json")
      return new Response(JSON.stringify(await exportAll(user), null, 2), {
        headers: { "content-type": "application/json", "content-disposition": `attachment; filename="mylife-backup-${today(user.timezone)}.json"` },
      });
    const [rows, wallets, cats] = await Promise.all([R.list("transactions", user, new URLSearchParams({ ...Object.fromEntries(q), limit: "5000" })), R.list("wallets", user), R.list("categories", user)]);
    const name = (list: readonly any[], id: string) => list.find((x) => x.id === id)?.name ?? "";
    const lines = [["Tanggal", "Jenis", "Jumlah", "Dompet", "Tujuan", "Kategori", "Catatan"],
      ...rows.map((t) => [t.date, t.type, t.amount, name(wallets, t.wallet_id), name(wallets, t.to_wallet_id), name(cats, t.category_id), t.note])];
    return new Response("\uFEFF" + lines.map((l) => l.map((c, i) => (i === 2 && typeof c === "number" ? c : csvCell(c))).join(",")).join("\r\n"), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="transaksi-${today(user.timezone)}.csv"` },
    });
  },
  notifications: async (_r, user) => {
    const due = await db()`select id, title, coalesce(snoozed_until, remind_at) as at from reminders
      where user_id = ${user.id} and status = 'active' and coalesce(snoozed_until, remind_at) <= now() + interval '15 minutes' order by 3 limit 20`;
    const t = today(user.timezone);
    return { reminders: [...due], events: await agenda(user, t, t) };
  },
  chat: async (_r, user) => ({
    ready: geminiReady(),
    messages: [...(await db()`select * from (select id, role, content from ai_messages where user_id = ${user.id} and channel = 'web' order by id desc limit 60) m order by id`)],
    pending: [...(await db()`select id, summary, status from ai_actions where user_id = ${user.id} and channel = 'web' and status = 'pending' and created_at > now() - interval '1 day' order by created_at`)],
  }),
  config: async (_r, user) => ({
    ai: { ready: geminiReady(), model: geminiModel() },
    whatsapp: {
      ready: waReady(), verifyToken: Boolean(process.env.WHATSAPP_VERIFY_TOKEN), appSecret: Boolean(process.env.WHATSAPP_APP_SECRET),
      template: process.env.WHATSAPP_TEMPLATE_NAME || "", cron: Boolean(process.env.CRON_SECRET),
      webhookUrl: `${process.env.APP_URL || "http://localhost:3000"}/api/whatsapp/webhook`,
    },
    messages: [...(await db()`select id, direction, body, status, error, created_at from wa_messages where user_id = ${user.id} order by created_at desc limit 50`)],
    sessions: [...(await db()`select user_agent, created_at from sessions where user_id = ${user.id} and expires_at > now() order by created_at desc`)],
  }),
};

const POSTS: Record<string, Handler> = {
  chat: async (req, user) => {
    const { message } = z.object({ message: z.string().trim().min(1).max(2000) }).parse(await body(req));
    await rateLimit(`ai:${user.id}`, 30, 10);
    return ai.chat(user, message);
  },
  confirm: async (req, user) => {
    const { id, approve } = z.object({ id: z.string().uuid(), approve: z.boolean() }).parse(await body(req));
    return ai.resolve(user, id, approve);
  },
  briefing: async (req, user) => {
    const { kind, refresh } = z.object({ kind: z.enum(["daily", "weekly"]), refresh: z.boolean().default(false) }).parse(await body(req));
    await rateLimit(`ai:${user.id}`, 30, 10);
    return ai.briefing(user, kind, refresh);
  },
  clearchat: async (_r, user) => {
    await db()`delete from ai_messages where user_id = ${user.id}`;
    await db()`delete from ai_actions where user_id = ${user.id}`;
  },
  settings: async (req, user) => {
    const data = z.object({
      name: z.string().trim().min(1).max(80),
      timezone: z.string().refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz), "zona waktu tidak dikenal"),
      currency: z.enum(["IDR", "USD", "SGD", "MYR", "EUR"]),
      theme: z.enum(["light", "dark", "system"]),
      whatsapp_number: z.string().trim().regex(/^(\d{8,15})?$/, "tulis angka saja dengan kode negara, mis. 62812xxxx").transform((v) => v || null),
      profile_done: z.boolean(),
      ai_access: z.record(z.string(), z.boolean()),
      notify: z.object({ browser: z.boolean(), whatsapp: z.boolean() }),
    }).partial().parse(await body(req));
    if (!Object.keys(data).length) throw new AppError("Tidak ada perubahan.");
    const sql = db();
    const patch: any = { ...data };
    if (data.ai_access) patch.ai_access = sql.json(data.ai_access);
    if (data.notify) patch.notify = sql.json(data.notify);
    await sql`update users set ${sql(patch)} where id = ${user.id}`;
  },
  watest: async (_r, user) => {
    if (!user.whatsapp_number) throw new AppError("Isi nomor WhatsApp dulu.");
    await rateLimit(`watest:${user.id}`, 5, 10);
    if (!(await send(user.id, user.whatsapp_number, "Tes dari MyLife AI berhasil.")))
      throw new AppError("Pesan gagal dikirim. Lihat riwayat pesan untuk penyebabnya.", 502);
  },
  import: async (req, user) => restore(user, await body(req)),
  wipe: async (req, user) => {
    const { password, account } = z.object({ password: z.string(), account: z.boolean().default(false) }).parse(await body(req));
    await rateLimit(`wipe:${user.id}`, 5, 15);
    const [u] = await db()`select password_hash from users where id = ${user.id}`;
    if (!(await verifyPassword(password, u.password_hash))) throw new AppError("Password salah.");
    if (account) await db().begin(async (sql) => {
      await sql`delete from transactions where user_id = ${user.id}`;
      await sql`delete from users where id = ${user.id}`;
    });
    else await wipe(user);
  },
};

const run = (table: Record<string, Handler>) =>
  authed<{ name: string }>(async (req, user, { name }) => {
    if (!Object.hasOwn(table, name)) throw new AppError("Tidak ditemukan.", 404);
    return table[name](req, user, new URL(req.url).searchParams);
  });
export const GET = run(GETS);
export const POST = run(POSTS);
