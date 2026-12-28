// Cadangan & pemulihan seluruh data milik satu pengguna (tanpa password, sesi, dan lampiran biner).
import { db } from "./db";
import { AppError } from "./http";
import type { User } from "./auth";

// Urutan penting: induk sebelum anak.
const TABLES = ["wallets", "categories", "debts", "debt_payments", "recurring", "transactions", "budgets", "goals",
  "habits", "habit_logs", "events", "reminders", "reminder_log", "tasks", "notes"];
const JSONB: Record<string, string> = { tasks: "subtasks" };

export async function exportAll(user: User) {
  const sql = db(), data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = [...(await sql`select * from ${sql(t)} where user_id = ${user.id}`)];
  return { app: "mylife-ai", version: 1, exportedAt: new Date().toISOString(), data };
}

export async function wipe(user: User) {
  await db().begin(async (sql) => {
    for (const t of [...TABLES].reverse().concat(["ai_messages", "ai_actions", "ai_briefings", "wa_messages"]))
      await sql`delete from ${sql(t)} where user_id = ${user.id}`;
  });
}

export async function restore(user: User, backup: any) {
  if (backup?.app !== "mylife-ai" || backup.version !== 1 || typeof backup.data !== "object") throw new AppError("File cadangan tidak dikenali.");
  try {
    await db().begin(async (sql) => {
      // Lampiran tidak ada di file cadangan; simpan dulu agar tidak ikut terhapus bersama catatannya.
      const files = await sql`select * from attachments where user_id = ${user.id}`;
      for (const t of [...TABLES].reverse()) await sql`delete from ${sql(t)} where user_id = ${user.id}`;
      for (const t of TABLES) {
        const cols = (await sql`select column_name from information_schema.columns where table_schema = 'public' and table_name = ${t}`).map((c) => c.column_name as string);
        for (const raw of backup.data[t] ?? []) {
          // user_id selalu dipaksa ke pemilik saat ini; kolom asing dibuang.
          const row: any = Object.fromEntries(Object.entries({ ...raw, user_id: user.id }).filter(([k]) => cols.includes(k)));
          if (JSONB[t]) row[JSONB[t]] = sql.json(row[JSONB[t]] ?? []);
          await sql`insert into ${sql(t)} ${sql(row)}`;
        }
      }
      for (const f of files) {
        const [note] = await sql`select 1 from notes where id = ${f.note_id} and user_id = ${user.id}`;
        if (note) await sql`insert into attachments ${sql({ ...f })}`;
      }
    });
  } catch (e) {
    console.error(e);
    throw new AppError("Pemulihan gagal; data lama tetap utuh. Periksa isi file cadangan.");
  }
}
