import { authed, body } from "@/lib/server/http";
import { act } from "@/lib/server/actions";

export const POST = authed<{ resource: string; id: string; action: string }>(async (req, user, p) =>
  act(user, p.resource, p.id, p.action, await body(req)),
);
