import { ZodError } from "zod";
import { currentUser, type User } from "./auth";

export class AppError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function fail(e: unknown) {
  if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof ZodError) {
    const i = e.issues[0];
    return Response.json({ error: `Input tidak valid (${i.path.join(".") || "data"}): ${i.message}` }, { status: 400 });
  }
  const code = (e as { code?: string }).code;
  if (code === "23505") return Response.json({ error: "Data dengan nilai yang sama sudah ada." }, { status: 409 });
  if (code === "23503") return Response.json({ error: "Data masih dipakai atau referensinya tidak ditemukan." }, { status: 409 });
  if (code === "23514" || code === "22P02" || code === "22007" || code === "22008" || code === "22003")
    return Response.json({ error: "Nilai yang dikirim tidak valid." }, { status: 400 });
  console.error(e);
  return Response.json({ error: "Terjadi kesalahan di server." }, { status: 500 });
}

// Permintaan yang mengubah data harus berasal dari situs sendiri (perlindungan CSRF).
export function checkOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) throw new AppError("Origin ditolak.", 403);
}

type Ctx<P> = { params: Promise<P> };
export const authed =
  <P = Record<string, never>>(fn: (req: Request, user: User, params: P) => Promise<unknown>) =>
  async (req: Request, ctx: Ctx<P>) => {
    try {
      checkOrigin(req);
      const user = await currentUser();
      if (!user) throw new AppError("Sesi berakhir. Silakan masuk kembali.", 401);
      const out = await fn(req, user, await ctx.params);
      return out instanceof Response ? out : Response.json(out ?? { ok: true });
    } catch (e) {
      return fail(e);
    }
  };

export const body = async (req: Request): Promise<Record<string, unknown>> => {
  const v = await req.json().catch(() => null);
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new AppError("Format data tidak valid.");
  return v as Record<string, unknown>;
};
