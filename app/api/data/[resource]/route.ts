import { authed, body } from "@/lib/server/http";
import * as R from "@/lib/server/resources";
import { createDebtMovement } from "@/lib/server/actions";
import { db } from "@/lib/server/db";
import { goalsWithProgress, habitsWithStats } from "@/lib/server/overview";

type P = { resource: string };

export const GET = authed<P>(async (req, user, { resource }) => {
  if (resource === "habits") return habitsWithStats(user);
  if (resource === "goals") return [...(await goalsWithProgress(user))];
  if (resource === "reminder_log")
    return [...(await db()`select * from reminder_log where user_id = ${user.id} order by at desc limit 100`)];
  return [...(await R.list(resource, user, new URL(req.url).searchParams))];
});

export const POST = authed<P>(async (req, user, { resource }) => {
  const input = await body(req);
  const row = await R.create(resource, user, input);
  if (resource === "debts" && input.wallet_id) await createDebtMovement(user, row.id, String(input.wallet_id));
  return row;
});
