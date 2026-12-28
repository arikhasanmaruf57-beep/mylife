import { runDue } from "@/lib/server/cron";
import { sha } from "@/lib/server/auth";
import { fail } from "@/lib/server/http";

export async function GET(req: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || sha(req.headers.get("authorization") ?? "") !== sha(`Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
    return Response.json(await runDue());
  } catch (e) {
    return fail(e);
  }
}
