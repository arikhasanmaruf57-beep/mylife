// CRUD generik: setiap resource punya skema validasi sendiri dan SELALU dibatasi ke pemiliknya.
import { z } from "zod";
import { db } from "./db";
import { AppError } from "./http";
import type { User } from "./auth";
import { zonedToUtc } from "../time";

const text = (max = 200) => z.string().trim().min(1, "wajib diisi").max(max);
const opt = (max = 200) => z.string().trim().max(max);
const money = z.coerce.number().finite().min(0).max(1e15);
const positive = money.refine((n) => n > 0, "harus lebih dari 0");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "format tanggal salah")
  .refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v), "tanggal tidak ada");
const local = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "format waktu salah");
const nul = <T extends z.ZodTypeAny>(s: T) => z.preprocess((v) => (v === "" || v === undefined ? null : v), s.nullable());
const uuid = z.string().uuid();
const repeat = z.enum(["none", "daily", "weekly", "monthly", "yearly"]);

type Def = { table: string; order: string; fields: Record<string, z.ZodTypeAny>; times?: string[]; dateCol?: string; search?: string[] };

export const resources: Record<string, Def> = {
  wallets: { table: "wallets", order: "created_at", fields: {
    name: text(60), kind: z.enum(["cash", "bank", "ewallet", "savings"]).default("cash"),
    opening_balance: z.coerce.number().finite().min(-1e15).max(1e15).default(0) } },
  categories: { table: "categories", order: "type, name", fields: { name: text(60), type: z.enum(["income", "expense"]) } },
  transactions: { table: "transactions", order: "date desc, created_at desc", dateCol: "date", search: ["note"], fields: {
    type: z.enum(["income", "expense", "transfer"]), amount: positive, wallet_id: uuid,
    to_wallet_id: nul(uuid), category_id: nul(uuid), date, note: opt(500).default("") } },
  budgets: { table: "budgets", order: "created_at", fields: { category_id: uuid, amount: positive } },
  recurring: { table: "recurring", order: "next_date", fields: {
    name: text(80), type: z.enum(["income", "expense"]).default("expense"), amount: positive, wallet_id: uuid,
    category_id: nul(uuid), repeat: z.enum(["daily", "weekly", "monthly", "yearly"]), next_date: date } },
  debts: { table: "debts", order: "due_date nulls last, created_at", fields: {
    kind: z.enum(["utang", "piutang"]), person: text(80), amount: positive, due_date: nul(date), note: opt(500).default("") } },
  goals: { table: "goals", order: "created_at desc", search: ["title"], fields: {
    title: text(), period: z.enum(["daily", "weekly", "monthly", "long"]).default("monthly"),
    target_value: positive, current_value: money.default(0), unit: opt(20).default(""),
    wallet_id: nul(uuid), deadline: nul(date) } },
  habits: { table: "habits", order: "created_at", search: ["name"], fields: { name: text(80) } },
  events: { table: "events", order: "starts_at", times: ["starts_at", "ends_at"], search: ["title", "location", "note"], fields: {
    title: text(), starts_at: local, ends_at: nul(local), repeat: repeat.default("none"), repeat_until: nul(date),
    category: opt(40).default(""), location: opt().default(""), note: opt(1000).default(""),
    remind_minutes: nul(z.coerce.number().int().min(0).max(10080)) } },
  reminders: { table: "reminders", order: "remind_at", times: ["remind_at"], search: ["title"], fields: {
    title: text(), remind_at: local, repeat: repeat.default("none"), category: opt(40).default("") } },
  tasks: { table: "tasks", order: "status = 'done', due_date nulls last, created_at desc", search: ["title", "description"], fields: {
    title: text(), description: opt(2000).default(""), status: z.enum(["todo", "doing", "done"]).default("todo"),
    priority: z.enum(["low", "medium", "high"]).default("medium"), due_date: nul(date), category: opt(40).default(""),
    subtasks: z.array(z.object({ title: text(), done: z.boolean() })).max(50).default([]) } },
  notes: { table: "notes", order: "pinned desc, updated_at desc", search: ["title", "content", "folder", "array_to_string(tags,' ')"], fields: {
    title: text(), content: opt(50000).default(""), folder: opt(60).default(""), category: opt(40).default(""),
    tags: z.array(text(30)).max(20).default([]), pinned: z.boolean().default(false) } },
};

function def(name: string): Def {
  const d = Object.hasOwn(resources, name) ? resources[name] : undefined;
  if (!d) throw new AppError("Resource tidak ditemukan.", 404);
  return d;
}

function prepare(d: Def, user: User, input: Record<string, unknown>, partial: boolean) {
  const keys = Object.keys(d.fields).filter((k) => !partial || k in input);
  const shape = Object.fromEntries(keys.map((k) => [k, d.fields[k]]));
  const data = z.object(shape).parse(input) as Record<string, any>;
  for (const k of d.times ?? []) if (data[k]) data[k] = zonedToUtc(data[k], user.timezone);
  if (d.table === "tasks" && data.subtasks) data.subtasks = db().json(data.subtasks);
  return data;
}

// Aturan yang bergantung pada gabungan beberapa kolom.
async function rules(d: Def, user: User, row: Record<string, any>) {
  if (d.table === "transactions") {
    if (row.type === "transfer") {
      if (!row.to_wallet_id) throw new AppError("Pilih dompet tujuan.");
      if (row.to_wallet_id === row.wallet_id) throw new AppError("Dompet asal dan tujuan harus berbeda.");
      row.category_id = null;
    } else row.to_wallet_id = null;
  }
  if (row.category_id && ["transactions", "recurring", "budgets"].includes(d.table)) {
    const want = d.table === "budgets" ? "expense" : row.type;
    const [c] = await db()`select type from categories where id = ${row.category_id} and user_id = ${user.id}`;
    if (!c || c.type !== want) throw new AppError("Kategori tidak sesuai dengan jenis transaksi.");
  }
  if (d.table === "events" && row.ends_at && row.ends_at < row.starts_at) throw new AppError("Waktu selesai sebelum waktu mulai.");
}

export async function list(name: string, user: User, q: URLSearchParams = new URLSearchParams()) {
  const d = def(name), sql = db();
  const term = q.get("q")?.trim();
  const from = q.get("from"), to = q.get("to");
  const limit = Math.min(Number(q.get("limit")) || 1000, 5000);
  const table = name === "wallets" ? "wallet_balances" : name === "debts" ? "debt_status" : d.table;
  return sql`
    select * from ${sql(table)} where user_id = ${user.id}
    ${term && d.search ? sql`and (${sql.unsafe(d.search.map((c) => `coalesce(${c},'')`).join(" || ' ' || "))}) ilike ${"%" + term.replace(/[\\%_]/g, "\\$&") + "%"}` : sql``}
    ${d.dateCol && from ? sql`and ${sql(d.dateCol)} >= ${date.parse(from)}` : sql``}
    ${d.dateCol && to ? sql`and ${sql(d.dateCol)} <= ${date.parse(to)}` : sql``}
    ${name === "transactions" && q.get("category_id") ? sql`and category_id = ${uuid.parse(q.get("category_id"))}` : sql``}
    ${name === "transactions" && q.get("type") ? sql`and type = ${q.get("type")}` : sql``}
    order by ${sql.unsafe(d.order)} limit ${limit}`;
}

export async function create(name: string, user: User, input: Record<string, unknown>) {
  const d = def(name), data = prepare(d, user, input, false);
  if (name === "recurring") data.anchor_date = data.next_date;
  if (name === "tasks" && data.status === "done") data.completed_at = new Date();
  await rules(d, user, data);
  const sql = db();
  const [row] = await sql`insert into ${sql(d.table)} ${sql({ ...data, user_id: user.id })} returning *`;
  return row;
}

export async function update(name: string, user: User, id: string, input: Record<string, unknown>) {
  const d = def(name), sql = db();
  const [old] = await sql`select * from ${sql(d.table)} where id = ${uuid.parse(id)} and user_id = ${user.id}`;
  if (!old) throw new AppError("Data tidak ditemukan.", 404);
  if (name === "transactions" && old.debt_id) throw new AppError("Transaksi utang/piutang diubah dari tab Utang & Piutang.");
  const data = prepare(d, user, input, true);
  if (!Object.keys(data).length) throw new AppError("Tidak ada perubahan.");
  const merged = { ...old, ...data };
  await rules(d, user, merged);
  if (name === "transactions") { data.to_wallet_id = merged.to_wallet_id; data.category_id = merged.category_id; }
  if (name === "tasks" && data.status) data.completed_at = data.status === "done" ? (old.completed_at ?? new Date()) : null;
  if (name === "recurring" && data.next_date && data.next_date !== old.next_date) data.anchor_date = data.next_date;
  if (name === "notes") data.updated_at = new Date();
  if (name === "reminders" && data.remind_at) Object.assign(data, { status: "active", snoozed_until: null, notified_for: null });
  if (name === "events") data.reminded_for = null;
  const [row] = await sql`update ${sql(d.table)} set ${sql(data)} where id = ${id} and user_id = ${user.id} returning *`;
  return row;
}

export async function remove(name: string, user: User, id: string) {
  const d = def(name), sql = db();
  if (name === "wallets") {
    const [used] = await sql`select 1 from transactions where user_id = ${user.id} and (wallet_id = ${uuid.parse(id)} or to_wallet_id = ${id}) limit 1`;
    if (used) throw new AppError("Dompet masih memiliki transaksi. Hapus atau pindahkan transaksinya dulu.", 409);
  }
  const rows = await sql`delete from ${sql(d.table)} where id = ${uuid.parse(id)} and user_id = ${user.id} returning id`;
  if (!rows.length) throw new AppError("Data tidak ditemukan.", 404);
}
