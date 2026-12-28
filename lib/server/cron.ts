import { db } from "./db";
import { send } from "./whatsapp";
import { addDays, localParts, occurrences, today, zonedToUtc, type Repeat } from "../time";

// Dipanggil tiap menit. Setiap pengingat "diklaim" secara atomik sebelum dikirim agar tidak dobel.
export async function runDue(now = new Date()) {
  const sql = db();
  let sent = 0, failed = 0;
  const users = await sql`select id, timezone, whatsapp_number from users
    where whatsapp_number is not null and notify->>'whatsapp' = 'true'`;
  for (const u of users) {
    const deliver = async (text: string) => ((await send(u.id, u.whatsapp_number, text)) ? sent++ : failed++);
    const due = await sql`update reminders set notified_for = coalesce(snoozed_until, remind_at)
      where user_id = ${u.id} and status = 'active' and coalesce(snoozed_until, remind_at) <= ${now}
        and notified_for is distinct from coalesce(snoozed_until, remind_at)
      returning title`;
    for (const r of due) await deliver(`Pengingat: ${r.title}`);

    const t = today(u.timezone, now);
    const events = await sql`select * from events where user_id = ${u.id} and remind_minutes is not null`;
    for (const e of events) {
      for (const at of occurrences(localParts(e.starts_at, u.timezone), e.repeat as Repeat, t, addDays(t, 8), e.repeat_until)) {
        const start = zonedToUtc(at, u.timezone);
        if (now.getTime() < start.getTime() - e.remind_minutes * 60000 || now > start) continue;
        const claimed = await sql`update events set reminded_for = ${start} where id = ${e.id} and reminded_for is distinct from ${start} returning 1`;
        if (claimed.length) await deliver(`Jadwal ${at.replace("T", " ")}: ${e.title}${e.location ? ` (${e.location})` : ""}`);
      }
    }
  }
  await sql`delete from sessions where expires_at < now()`;
  return { sent, failed };
}
