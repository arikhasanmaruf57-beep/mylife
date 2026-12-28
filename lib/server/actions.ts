// Aksi khusus di luar CRUD biasa.
import { z } from "zod";
import { db } from "./db";
import { AppError } from "./http";
import type { User } from "./auth";
import { nextDate, nextOccurrence, today, type Repeat } from "../time";

export async function act(user: User, resource: string, id: string, action: string, input: Record<string, unknown>) {
  const sql = db();
  z.string().uuid().parse(id);
  const day = today(user.timezone);
  const key = `${resource}/${action}`;

  if (key === "recurring/pay" || key === "recurring/skip") {
    return sql.begin(async (tx) => {
      // FOR UPDATE: klik ganda tidak boleh mencatat tagihan dua kali.
      const [r] = await tx`select * from recurring where id = ${id} and user_id = ${user.id} for update`;
      if (!r) throw new AppError("Data tidak ditemukan.", 404);
      if (input.due && input.due !== r.next_date) throw new AppError("Tagihan periode ini sudah diproses.", 409);
      if (action === "pay")
        await tx`insert into transactions (user_id, type, amount, wallet_id, category_id, date, note)
          values (${user.id}, ${r.type}, ${r.amount}, ${r.wallet_id}, ${r.category_id}, ${day}, ${r.name})`;
      const next = nextDate(r.anchor_date, r.repeat as Repeat, r.next_date);
      await tx`update recurring set next_date = ${next} where id = ${id}`;
      return { next_date: next };
    });
  }

  if (key === "debts/pay") {
    const { amount, wallet_id } = z.object({
      amount: z.coerce.number().positive(), wallet_id: z.string().uuid().or(z.literal("")).optional(),
    }).parse(input);
    return sql.begin(async (tx) => {
      const [d] = await tx`select * from debts where id = ${id} and user_id = ${user.id} for update`;
      if (!d) throw new AppError("Data tidak ditemukan.", 404);
      const [{ paid }] = await tx`select coalesce(sum(amount), 0) as paid from debt_payments where debt_id = ${id}`;
      if (amount > d.amount - paid + 0.001) throw new AppError("Pembayaran melebihi sisa.");
      const [p] = await tx`insert into debt_payments (user_id, debt_id, amount, date)
        values (${user.id}, ${id}, ${amount}, ${day}) returning id`;
      if (wallet_id)
        await tx`insert into transactions (user_id, type, amount, wallet_id, date, note, debt_id, debt_payment_id)
          values (${user.id}, ${d.kind === "utang" ? "expense" : "income"}, ${amount}, ${wallet_id}, ${day},
                  ${(d.kind === "utang" ? "Bayar utang ke " : "Terima piutang dari ") + d.person}, ${id}, ${p.id})`;
      return { remaining: d.amount - paid - amount };
    });
  }

  if (key === "habits/toggle") {
    const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(day).parse(input.date);
    if (date > day) throw new AppError("Tidak bisa menandai tanggal yang belum tiba.");
    const [h] = await sql`select 1 from habits where id = ${id} and user_id = ${user.id}`;
    if (!h) throw new AppError("Data tidak ditemukan.", 404);
    const del = await sql`delete from habit_logs where habit_id = ${id} and date = ${date} returning 1`;
    if (!del.length) await sql`insert into habit_logs (habit_id, user_id, date) values (${id}, ${user.id}, ${date}) on conflict do nothing`;
    return { done: !del.length };
  }

  if (key === "goals/progress") {
    const value = z.coerce.number().min(0).parse(input.current_value);
    const [g] = await sql`update goals set current_value = ${value},
      achieved_at = case when ${value}::numeric >= target_value then coalesce(achieved_at, now()) else null end
      where id = ${id} and user_id = ${user.id} returning *`;
    if (!g) throw new AppError("Data tidak ditemukan.", 404);
    return g;
  }

  if (key === "reminders/done" || key === "reminders/snooze") {
    const [r] = await sql`select * from reminders where id = ${id} and user_id = ${user.id}`;
    if (!r) throw new AppError("Data tidak ditemukan.", 404);
    if (r.status === "done") throw new AppError("Pengingat sudah selesai.", 409);
    if (action === "snooze") {
      const minutes = z.coerce.number().int().min(1).max(10080).parse(input.minutes);
      await sql`update reminders set snoozed_until = now() + make_interval(mins => ${minutes}), notified_for = null where id = ${id}`;
    } else if (r.repeat === "none") {
      await sql`update reminders set status = 'done', snoozed_until = null where id = ${id}`;
    } else {
      const next = nextOccurrence(r.remind_at, r.repeat, user.timezone, new Date(Math.max(Date.now(), r.remind_at.getTime())));
      await sql`update reminders set remind_at = ${next}, snoozed_until = null, notified_for = null where id = ${id}`;
    }
    await sql`insert into reminder_log (user_id, title, action) values (${user.id}, ${r.title}, ${action === "done" ? "Selesai" : "Ditunda"})`;
    return { ok: true };
  }

  throw new AppError("Aksi tidak dikenal.", 404);
}

// Utang/piutang baru yang langsung mengubah saldo dompet (opsional).
export async function createDebtMovement(user: User, debtId: string, walletId: string) {
  const sql = db();
  const [d] = await sql`select * from debts where id = ${debtId} and user_id = ${user.id}`;
  await sql`insert into transactions (user_id, type, amount, wallet_id, date, note, debt_id)
    values (${user.id}, ${d.kind === "utang" ? "income" : "expense"}, ${d.amount}, ${walletId}, ${today(user.timezone)},
            ${(d.kind === "utang" ? "Pinjaman dari " : "Meminjamkan ke ") + d.person}, ${debtId})`;
}
