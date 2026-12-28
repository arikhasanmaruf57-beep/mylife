// Semua angka dashboard, laporan, briefing, dan saran dihitung dari data nyata di sini.
import { db } from "./db";
import type { User } from "./auth";
import { addDays, localParts, occurrences, streak, today, type Repeat } from "../time";

export async function agenda(user: User, from: string, to: string) {
  const events = await db()`select * from events where user_id = ${user.id}`;
  return events
    .flatMap((e) =>
      occurrences(localParts(e.starts_at, user.timezone), e.repeat as Repeat, from, to, e.repeat_until).map((at) => ({
        id: e.id as string, title: e.title as string, at, location: e.location as string, category: e.category as string,
      })),
    )
    .sort((a, b) => a.at.localeCompare(b.at));
}

export async function financeSummary(user: User, from: string, to: string) {
  const sql = db();
  const [totals] = await sql`select
    coalesce(sum(amount) filter (where type = 'income'), 0) as income,
    coalesce(sum(amount) filter (where type = 'expense'), 0) as expense
    from transactions where user_id = ${user.id} and debt_id is null and date between ${from} and ${to}`;
  const byCategory = await sql`select coalesce(c.name, 'Tanpa kategori') as name, sum(t.amount) as total
    from transactions t left join categories c on c.id = t.category_id
    where t.user_id = ${user.id} and t.type = 'expense' and t.debt_id is null and t.date between ${from} and ${to}
    group by 1 order by 2 desc`;
  const daily = await sql`select date,
    coalesce(sum(amount) filter (where type = 'income'), 0) as income,
    coalesce(sum(amount) filter (where type = 'expense'), 0) as expense
    from transactions where user_id = ${user.id} and debt_id is null and type <> 'transfer' and date between ${from} and ${to}
    group by date order by date`;
  const budgets = await sql`select b.id, c.name, b.amount,
    coalesce((select sum(t.amount) from transactions t where t.user_id = b.user_id and t.category_id = b.category_id
      and t.type = 'expense' and t.debt_id is null and t.date between ${from} and ${to}), 0) as spent
    from budgets b join categories c on c.id = b.category_id where b.user_id = ${user.id} order by c.name`;
  return {
    income: totals.income as number, expense: totals.expense as number,
    byCategory: [...byCategory] as unknown as { name: string; total: number }[],
    daily: [...daily] as unknown as { date: string; income: number; expense: number }[],
    budgets: [...budgets] as unknown as { id: string; name: string; amount: number; spent: number }[],
  };
}

export async function habitsWithStats(user: User) {
  const sql = db(), t = today(user.timezone);
  const habits = await sql`select h.id, h.name,
    coalesce(array_agg(l.date::text) filter (where l.date is not null), '{}') as dates
    from habits h left join habit_logs l on l.habit_id = h.id where h.user_id = ${user.id}
    group by h.id order by h.created_at`;
  return habits.map((h) => {
    const dates = h.dates as string[];
    return {
      id: h.id as string, name: h.name as string, dates, ...streak(dates, t),
      rate30: Math.round((dates.filter((d) => d > addDays(t, -30)).length / 30) * 100),
    };
  });
}

export async function goalsWithProgress(user: User) {
  return db()`select g.*, coalesce(w.balance, g.current_value) as progress_value
    from goals g left join wallet_balances w on w.id = g.wallet_id
    where g.user_id = ${user.id} order by g.created_at desc`;
}

export async function dashboard(user: User) {
  const sql = db(), t = today(user.timezone), monthStart = t.slice(0, 7) + "-01";
  const monthEnd = addDays(addDays(monthStart, 32).slice(0, 7) + "-01", -1);
  const [{ total }] = await sql`select coalesce(sum(balance), 0) as total from wallet_balances where user_id = ${user.id}`;
  const fin = await financeSummary(user, monthStart, monthEnd);
  const daily = (await financeSummary(user, addDays(t, -13), t)).daily;
  // Selalu 14 batang, termasuk hari tanpa transaksi.
  const trend = daily.length
    ? Array.from({ length: 14 }, (_, i) => addDays(t, i - 13)).map((date) => daily.find((x) => x.date === date) ?? { date, income: 0, expense: 0 })
    : [];
  const tasks = await sql`select id, title, priority, due_date, status from tasks
    where user_id = ${user.id} and status <> 'done' order by due_date nulls last, priority = 'high' desc limit 6`;
  const [counts] = await sql`select count(*) filter (where status <> 'done')::int as open,
    count(*) filter (where status <> 'done' and due_date < ${t})::int as overdue from tasks where user_id = ${user.id}`;
  const reminders = await sql`select id, title, coalesce(snoozed_until, remind_at) as at from reminders
    where user_id = ${user.id} and status = 'active' order by 3 limit 5`;
  const bills = await sql`select id, name, amount, next_date from recurring
    where user_id = ${user.id} and type = 'expense' and next_date <= ${addDays(t, 7)} order by next_date limit 5`;
  const activity = await sql`
    select * from (
      select 'Transaksi' as kind, coalesce(nullif(note, ''), type) as title, created_at as at from transactions where user_id = ${user.id}
      union all select 'Tugas', title, created_at from tasks where user_id = ${user.id}
      union all select 'Catatan', title, updated_at from notes where user_id = ${user.id}
      union all select 'Jadwal', title, created_at from events where user_id = ${user.id}
      union all select 'Pengingat', title, created_at from reminders where user_id = ${user.id}
    ) a order by at desc limit 6`;
  const budgetTotal = fin.budgets.reduce((s, b) => s + b.amount, 0);
  const budgetSpent = fin.budgets.reduce((s, b) => s + b.spent, 0);
  const data = {
    date: t, balance: total as number, income: fin.income, expense: fin.expense,
    budgetLeft: budgetTotal ? budgetTotal - budgetSpent : null,
    trend, agenda: await agenda(user, t, t), tasks: [...tasks], counts, reminders: [...reminders], bills: [...bills],
    goals: (await goalsWithProgress(user)).slice(0, 4), activity: [...activity], budgets: fin.budgets,
  };
  return { ...data, suggestions: suggestions(data) };
}

// Saran berbasis aturan: hanya menyebut hal yang benar-benar ada di data.
export function suggestions(d: {
  date: string; income: number; expense: number; counts: any;
  budgets: { name: string; amount: number; spent: number }[]; bills: any[];
}) {
  const out: string[] = [];
  for (const b of d.budgets) {
    const p = Math.round((b.spent / b.amount) * 100);
    if (p >= 100) out.push(`Anggaran ${b.name} sudah terlampaui (${p}%).`);
    else if (p >= 80) out.push(`Anggaran ${b.name} sudah terpakai ${p}%.`);
  }
  if (d.counts.overdue) out.push(`${d.counts.overdue} tugas melewati tenggat. Kerjakan atau jadwalkan ulang.`);
  if (d.bills.length) out.push(`${d.bills.length} tagihan jatuh tempo dalam 7 hari atau sudah lewat.`);
  if (d.income > 0 && d.expense > d.income) out.push("Pengeluaran bulan ini melebihi pemasukan.");
  return out.slice(0, 4);
}

export async function reports(user: User, from: string, to: string) {
  const sql = db();
  const finance = await financeSummary(user, from, to);
  const [tasks] = await sql`select
    count(*) filter (where (completed_at at time zone ${user.timezone})::date between ${from} and ${to})::int as completed,
    count(*) filter (where (created_at at time zone ${user.timezone})::date between ${from} and ${to})::int as created,
    count(*) filter (where status <> 'done')::int as open from tasks where user_id = ${user.id}`;
  const completedDaily = await sql`select (completed_at at time zone ${user.timezone})::date::text as date, count(*)::int as n
    from tasks where user_id = ${user.id} and (completed_at at time zone ${user.timezone})::date between ${from} and ${to} group by 1 order by 1`;
  const habits = (await habitsWithStats(user)).map((h) => ({
    name: h.name, done: h.dates.filter((d) => d >= from && d <= to).length, current: h.current,
  }));
  return { from, to, finance, tasks, completedDaily: [...completedDaily], habits, goals: [...(await goalsWithProgress(user))] };
}
