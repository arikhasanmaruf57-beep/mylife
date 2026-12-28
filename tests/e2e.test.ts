// Uji ujung ke ujung: aplikasi nyata + Postgres nyata; Gemini & WhatsApp diganti server tiruan.
// Prasyarat: `npm run build` dan TEST_DATABASE_URL menunjuk ke database KOSONG khusus uji.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { createHmac } from "node:crypto";
import postgres from "postgres";

const DB = process.env.TEST_DATABASE_URL;
const APP = "http://localhost:3123", MOCK = "http://localhost:3124";
const opts = { skip: DB ? false : "TEST_DATABASE_URL belum diisi" };
let app: ChildProcess, mock: Server, sql: ReturnType<typeof postgres>;
const sent: any[] = [], geminiRequests: any[] = [];
let script: any[] = [];

before(async () => {
  if (!DB) return;
  mock = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const json = JSON.parse(raw || "{}");
      res.setHeader("content-type", "application/json");
      if (req.url!.includes("generateContent")) {
        geminiRequests.push(json);
        res.end(JSON.stringify({ candidates: [{ content: { role: "model", parts: script.shift() ?? [{ text: "Siap." }] } }] }));
      } else {
        sent.push(json);
        res.end(JSON.stringify({ messages: [{ id: `wamid.out.${sent.length}` }] }));
      }
    });
  }).listen(3124);
  sql = postgres(DB, { onnotice: () => {} });
  await sql.unsafe("drop schema public cascade; create schema public;");
  execFileSync("npx", ["tsx", "scripts/migrate.ts"], { env: { ...process.env, DATABASE_URL: DB } });
  execFileSync("npx", ["tsx", "scripts/migrate.ts"], { env: { ...process.env, DATABASE_URL: DB } }); // harus idempoten
  app = spawn("npx", ["next", "start", "-p", "3123"], { detached: true, stdio: ["ignore", "ignore", "inherit"], env: {
    ...process.env, DATABASE_URL: DB, APP_URL: APP, GEMINI_API_KEY: "test", GEMINI_BASE_URL: MOCK,
    WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1", WHATSAPP_APP_SECRET: "appsecret", WHATSAPP_VERIFY_TOKEN: "vt",
    WHATSAPP_BASE_URL: MOCK, CRON_SECRET: "cs", ALLOW_REGISTRATION: "true", NO_PROXY: "localhost", no_proxy: "localhost" } });
  for (let i = 0; i < 60; i++) {
    try { await fetch(APP + "/login"); return; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  throw new Error("server tidak menyala");
});
after(async () => { if (app) process.kill(-app.pid!); mock?.close(); await sql?.end(); });

function client() {
  let cookie = "", n = Math.random();
  return async (path: string, method = "GET", data?: unknown, headers: Record<string, string> = {}) => {
    const form = data instanceof FormData;
    const res = await fetch(`${APP}/api/${path}`, { method, body: form ? data : data ? JSON.stringify(data) : undefined,
      headers: { cookie, "x-forwarded-for": String(n), ...(data && !form ? { "content-type": "application/json" } : {}), ...headers } });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    let out: any = text;
    try { out = JSON.parse(text); } catch {}
    return { status: res.status, body: out, set };
  };
}

const a = client(), b = client();
let wallet: any, bank: any, food: any, today = "";
const balance = async (id: string) => (await a("data/wallets")).body.find((w: any) => w.id === id).balance;

test("autentikasi & sesi", opts, async () => {
  assert.equal((await a("me")).status, 401);
  const r = await a("auth/register", "POST", { name: "Arik", email: "a@x.id", password: "rahasia123" });
  assert.equal(r.status, 200);
  assert.match(r.set!, /HttpOnly/i);
  assert.equal((await a("me")).body.email, "a@x.id");
  assert.equal((await b("auth/register", "POST", { name: "B", email: "b@x.id", password: "rahasia123" })).status, 200);
  assert.equal((await client()("auth/login", "POST", { email: "a@x.id", password: "salah" })).status, 401);
  assert.equal((await a("settings", "POST", { name: "X" }, { origin: "https://jahat.example" })).status, 403);
  const x = client();
  await x("auth/login", "POST", { email: "a@x.id", password: "rahasia123" });
  await x("auth/logout", "POST", {});
  assert.equal((await x("me")).status, 401);
});

test("keuangan: saldo, transfer, validasi, isolasi pengguna", opts, async () => {
  today = (await a("dashboard")).body.date;
  wallet = (await a("data/wallets")).body[0];
  food = (await a("data/categories")).body.find((c: any) => c.name === "Makan");
  bank = (await a("data/wallets", "POST", { name: "Bank", kind: "bank", opening_balance: 1000000 })).body;
  const tx = (d: object) => a("data/transactions", "POST", { wallet_id: wallet.id, date: today, ...d });
  assert.equal((await tx({ type: "income", amount: 500000 })).status, 200);
  const ex = await tx({ type: "expense", amount: 25000, category_id: food.id, note: "=HYPERLINK(1)" });
  assert.equal(ex.status, 200);
  assert.equal((await tx({ type: "transfer", amount: 100000, to_wallet_id: bank.id })).status, 200);
  assert.equal(await balance(wallet.id), 375000);
  assert.equal(await balance(bank.id), 1100000);
  assert.equal((await a(`data/transactions/${ex.body.id}`, "PATCH", { amount: 30000 })).status, 200);
  assert.equal(await balance(wallet.id), 370000);
  for (const bad of [{ type: "expense", amount: -1 }, { type: "transfer", amount: 1, to_wallet_id: wallet.id }, { type: "income", amount: 1, category_id: food.id }, { type: "expense", amount: 1, date: "2026-02-30" }])
    assert.equal((await tx(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await a(`data/wallets/${bank.id}`, "DELETE")).status, 409);
  const d = (await a("dashboard")).body;
  assert.equal(d.balance, 1470000);
  assert.equal(d.income, 500000);
  assert.equal(d.expense, 30000);
  // pengguna lain tidak boleh melihat, mengubah, atau memakai dompet A
  assert.equal((await b("data/transactions")).body.length, 0);
  assert.equal((await b(`data/transactions/${ex.body.id}`, "PATCH", { amount: 1 })).status, 404);
  assert.equal((await b(`data/transactions/${ex.body.id}`, "DELETE")).status, 404);
  assert.equal((await b("data/transactions", "POST", { type: "income", amount: 5, wallet_id: wallet.id, date: today })).status, 409);
  assert.equal((await a("data/users")).status, 404);
  const csv = (await a("export")).body as string;
  assert.match(csv, /"'=HYPERLINK\(1\)"/);
});

test("anggaran, tagihan rutin, utang", opts, async () => {
  assert.equal((await a("data/budgets", "POST", { category_id: food.id, amount: 100000 })).status, 200);
  assert.equal((await a("dashboard")).body.budgetLeft, 70000);
  const r = (await a("data/recurring", "POST", { name: "Internet", amount: 50000, wallet_id: wallet.id, repeat: "monthly", next_date: today, category_id: "" })).body;
  const pay = () => a(`do/recurring/${r.id}/pay`, "POST", { due: r.next_date });
  const both = await Promise.all([pay(), pay()]);
  assert.deepEqual(both.map((x) => x.status).sort(), [200, 409]);
  assert.equal(await balance(wallet.id), 320000);
  const debt = (await a("data/debts", "POST", { kind: "utang", person: "Budi", amount: 200000, wallet_id: wallet.id })).body;
  assert.equal(await balance(wallet.id), 520000);
  assert.equal((await a(`do/debts/${debt.id}/pay`, "POST", { amount: 999999, wallet_id: wallet.id })).status, 400);
  assert.equal((await a(`do/debts/${debt.id}/pay`, "POST", { amount: 50000, wallet_id: wallet.id })).status, 200);
  assert.equal(await balance(wallet.id), 470000);
  assert.equal((await a("data/debts")).body[0].paid, 50000);
  const d = (await a("dashboard")).body;
  assert.equal(d.income, 500000, "pinjaman bukan pemasukan");
  assert.equal(d.expense, 80000);
});

test("jadwal, pengingat, tugas, target, catatan, lampiran, pencarian", opts, async () => {
  const ev = await a("data/events", "POST", { title: "Kalkulus", starts_at: `${today}T23:00`, repeat: "weekly", remind_minutes: "" });
  assert.equal(ev.status, 200);
  assert.equal((await a(`agenda?from=${today}&to=${today}`)).body[0].at, `${today}T23:00`);
  const rem = (await a("data/reminders", "POST", { title: "Bayar UKT", remind_at: "2020-01-01T08:00" })).body;
  assert.equal((await a(`do/reminders/${rem.id}/snooze`, "POST", { minutes: 10 })).status, 200);
  assert.equal((await a(`do/reminders/${rem.id}/done`, "POST", {})).status, 200);
  assert.equal((await a("data/reminder_log")).body.length, 2);
  const task = (await a("data/tasks", "POST", { title: "Laporan", subtasks: [{ title: "bab 1", done: false }] })).body;
  const done = await a(`data/tasks/${task.id}`, "PATCH", { status: "done" });
  assert.ok(done.body.completed_at);
  assert.equal(done.body.subtasks[0].title, "bab 1", "PATCH sebagian tidak menimpa kolom lain");
  const habit = (await a("data/habits", "POST", { name: "Baca" })).body;
  await a(`do/habits/${habit.id}/toggle`, "POST", {});
  assert.equal((await a("data/habits")).body[0].current, 1);
  assert.equal((await b(`do/habits/${habit.id}/toggle`, "POST", {})).status, 404);
  const goal = (await a("data/goals", "POST", { title: "Tabungan", target_value: 1000000, wallet_id: bank.id })).body;
  assert.equal((await a("data/goals")).body.find((g: any) => g.id === goal.id).progress_value, 1100000);
  const note = (await a("data/notes", "POST", { title: "Ohm", content: "V = I R", tags: [] })).body;
  assert.equal((await a(`data/notes/${note.id}`, "PATCH", { tags: ["fisika"], pinned: true })).status, 200);
  assert.equal((await a("data/notes?q=fisika")).body.length, 1);
  const form = new FormData();
  form.set("note", note.id); form.set("file", new File(["halo"], "a.txt"));
  assert.equal((await a("attachments", "POST", form)).status, 200);
  const file = (await a(`attachments?note=${note.id}`)).body[0];
  assert.equal((await a(`attachments?id=${file.id}`)).body, "halo");
  assert.equal((await b(`attachments?id=${file.id}`)).status, 404);
  assert.equal((await a("search?q=Ohm")).body[0].type, "Catatan");
  assert.equal((await a(`reports?from=${today.slice(0, 7)}-01&to=${today}`)).body.tasks.completed, 1);
});

test("AI: usulan harus dikonfirmasi, data dibatasi izin", opts, async () => {
  const before = await balance(wallet.id);
  script = [[{ functionCall: { id: "1", name: "add_transaction", args: { type: "expense", amount: 25000, category: "makan" } }, thoughtSignature: "sig" }], [{ text: "Mohon konfirmasi." }]];
  const r = await a("chat", "POST", { message: "catat 25 ribu makan" });
  assert.equal(r.status, 200);
  assert.equal(r.body.actions.length, 1);
  assert.equal(await balance(wallet.id), before, "belum tersimpan sebelum konfirmasi");
  assert.equal(geminiRequests.at(-1).contents.at(-2).parts[0].thoughtSignature, "sig");
  const id = r.body.actions[0].id;
  assert.equal((await b("confirm", "POST", { id, approve: true })).status, 409);
  assert.match((await a("confirm", "POST", { id, approve: true })).body.message, /^Tersimpan/);
  assert.equal((await a("confirm", "POST", { id, approve: true })).status, 409);
  assert.equal(await balance(wallet.id), before - 25000);
  await a("settings", "POST", { ai_access: { finance: false } });
  script = [[{ functionCall: { name: "get_finance_summary", args: { from: today, to: today } } }], [{ text: "Tidak diizinkan." }]];
  await a("chat", "POST", { message: "berapa pengeluaran?" });
  const last = geminiRequests.at(-1);
  assert.ok(last.contents.at(-1).parts[0].functionResponse.response.error);
  assert.ok(!last.tools[0].functionDeclarations.some((t: any) => t.name === "add_transaction"));
  await a("briefing", "POST", { kind: "daily", refresh: true });
  assert.ok(!JSON.stringify(geminiRequests.at(-1)).includes("saldo"));
  await a("settings", "POST", { ai_access: { finance: true } });
});

const hook = (payload: object, secret = "appsecret") => {
  const raw = JSON.stringify(payload);
  return fetch(`${APP}/api/whatsapp/webhook`, { method: "POST", body: raw,
    headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", secret).update(raw).digest("hex") } });
};
const incoming = (id: string, text: string, from = "628111111111") => ({ entry: [{ changes: [{ value: { messages: [{ id, from, type: "text", text: { body: text } }] } }] }] });
const until = async (cond: () => boolean) => { for (let i = 0; i < 80 && !cond(); i++) await new Promise((r) => setTimeout(r, 100)); assert.ok(cond(), "timeout"); };

test("WhatsApp: verifikasi, signature, deduplikasi, konfirmasi, status", opts, async () => {
  await a("settings", "POST", { whatsapp_number: "628111111111", notify: { browser: false, whatsapp: true } });
  assert.equal((await (await fetch(`${APP}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=42`)).text()), "42");
  assert.equal((await fetch(`${APP}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=x`)).status, 403);
  assert.equal((await hook(incoming("m0", "hai"), "palsu")).status, 401);
  script = [[{ functionCall: { name: "add_task", args: { title: "Dari WA" } } }], [{ text: "ok" }]];
  await hook(incoming("m1", "tambah tugas Dari WA"));
  await until(() => sent.length === 1);
  assert.match(sent[0].text.body, /Balas YA/);
  await hook(incoming("m1", "tambah tugas Dari WA")); // duplikat
  await hook(incoming("m2", "halo", "628999999999")); // nomor asing
  await hook(incoming("m3", "ya"));
  await until(() => sent.length === 2);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(sent.length, 2);
  assert.equal((await a("data/tasks?q=Dari WA")).body.length, 1);
  await hook({ entry: [{ changes: [{ value: { statuses: [{ id: "wamid.out.1", status: "delivered" }] } }] }] });
  assert.ok((await a("config")).body.messages.some((m: any) => m.status === "delivered"));
});

test("cron: pengingat terkirim sekali; template di luar 24 jam", opts, async () => {
  assert.equal((await fetch(`${APP}/api/cron`)).status, 401);
  const cron = async () => (await fetch(`${APP}/api/cron`, { headers: { authorization: "Bearer cs" } })).json();
  await a("data/reminders", "POST", { title: "Minum obat", remind_at: "2020-01-01T08:00" });
  assert.deepEqual(await cron(), { sent: 1, failed: 0 });
  assert.deepEqual(await cron(), { sent: 0, failed: 0 });
  await sql`update wa_messages set created_at = now() - interval '2 days'`;
  await a("data/reminders", "POST", { title: "Lagi", remind_at: "2020-01-01T08:00" });
  assert.deepEqual(await cron(), { sent: 0, failed: 1 });
});

test("cadangan, pemulihan, reset password, hapus data", opts, async () => {
  const before = (await a("data/wallets")).body.map((w: any) => w.balance);
  const backup = (await a("export?format=json")).body;
  assert.equal(backup.app, "mylife-ai");
  const restored = await a("import", "POST", backup);
  assert.equal(restored.status, 200, JSON.stringify(restored.body));
  assert.deepEqual((await a("data/wallets")).body.map((w: any) => w.balance), before);
  assert.equal((await sql`select count(*)::int as n from attachments`)[0].n, 1);
  assert.equal((await b("import", "POST", backup)).status, 400, "cadangan orang lain tidak boleh menimpa");
  assert.equal((await a("wipe", "POST", { password: "salah" })).status, 400);
  assert.equal((await a("wipe", "POST", { password: "rahasia123" })).status, 200);
  assert.equal((await a("data/transactions")).body.length, 0);
  assert.equal((await b("data/wallets")).body.length, 1);
  assert.equal((await client()("auth/forgot", "POST", { email: "tidakada@x.id" })).status, 503);
  assert.equal((await b("wipe", "POST", { password: "rahasia123", account: true })).status, 200);
  assert.equal((await b("me")).status, 401);
});
