import { authed, body } from "@/lib/server/http";
import * as R from "@/lib/server/resources";

type P = { resource: string; id: string };
export const PATCH = authed<P>(async (req, user, { resource, id }) => R.update(resource, user, id, await body(req)));
export const DELETE = authed<P>(async (_req, user, { resource, id }) => R.remove(resource, user, id));
