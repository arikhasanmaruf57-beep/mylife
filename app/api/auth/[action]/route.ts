import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { COOKIE, createUser, currentUser, hashPassword, rateLimit, sessionToken, sha, startSession, verifyPassword } from "@/lib/server/auth";
import { AppError, body, checkOrigin, fail } from "@/lib/server/http";

const email = z.string().trim().toLowerCase().email("email tidak valid").max(200);
const password = z.string().min(8, "minimal 8 karakter").max(200);

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  try {
    checkOrigin(req);
    const { action } = await params;
    const sql = db();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    const agent = req.headers.get("user-agent") ?? "";

    if (action === "logout") {
      const token = await sessionToken();
      if (token) await sql`delete from sessions where token_hash = ${sha(token)}`;
      (await cookies()).delete(COOKIE);
      return Response.json({ ok: true });
    }
    const input = await body(req);

    if (action === "register") {
      await rateLimit(`register:${ip}`, 5, 60);
      const data = z.object({ name: z.string().trim().min(1, "wajib diisi").max(80), email, password }).parse(input);
      const [{ n }] = await sql`select count(*)::int as n from users`;
      if (n > 0 && process.env.ALLOW_REGISTRATION !== "true") throw new AppError("Pendaftaran ditutup. Aplikasi ini bersifat pribadi.", 403);
      const [exists] = await sql`select 1 from users where email = ${data.email}`;
      if (exists) throw new AppError("Email sudah terdaftar.", 409);
      await startSession(await createUser(data.email, data.password, data.name), agent);
    } else if (action === "login") {
      const data = z.object({ email, password: z.string().max(200) }).parse(input);
      await rateLimit(`login:${ip}:${data.email}`, 10, 15);

      // Temporary owner account for Vercel Preview only. Credentials must be
      // configured as environment variables and are never stored in source code.
      const previewEmail = process.env.PREVIEW_ADMIN_EMAIL?.trim().toLowerCase();
      const previewPassword = process.env.PREVIEW_ADMIN_PASSWORD;
      if (
        process.env.VERCEL_ENV === "preview" &&
        previewEmail &&
        previewPassword &&
        data.email === previewEmail &&
        data.password === previewPassword
      ) {
        const [previewUser] = await sql`select id from users where email = ${previewEmail}`;
        if (!previewUser) {
          const id = await createUser(previewEmail, previewPassword, "Admin Preview");
          await startSession(id, agent);
          return Response.json({ ok: true });
        }
      }

      const [u] = await sql`select id, password_hash from users where email = ${data.email}`;
      if (!u || !(await verifyPassword(data.password, u.password_hash))) throw new AppError("Email atau password salah.", 401);
      await startSession(u.id, agent);
    } else if (action === "forgot") {
      const data = z.object({ email }).parse(input);
      await rateLimit(`forgot:${ip}`, 5, 60);
      const production = process.env.NODE_ENV === "production";
      if (production && !process.env.RESEND_API_KEY)
        throw new AppError("Email reset belum dikonfigurasi. Jalankan: npm run reset-password (lihat panduan).", 503);
      const [u] = await sql`select id from users where email = ${data.email}`;
      if (u) {
        const token = randomBytes(32).toString("base64url");
        await sql`delete from reset_tokens where user_id = ${u.id}`;
        await sql`insert into reset_tokens (token_hash, user_id, expires_at) values (${sha(token)}, ${u.id}, now() + interval '30 minutes')`;
        const link = `${process.env.APP_URL || "http://localhost:3000"}/reset?token=${token}`;
        if (process.env.RESEND_API_KEY) {
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
            body: JSON.stringify({ from: process.env.MAIL_FROM || "onboarding@resend.dev", to: data.email,
              subject: "Reset password MyLife AI", text: `Buka tautan ini dalam 30 menit:\n${link}` }),
          });
          if (!res.ok) console.error("Resend", res.status, await res.text());
        } else console.log(`[DEV] Tautan reset password: ${link}`);
      }
      return Response.json({ message: "Jika email terdaftar, tautan reset sudah dikirim." });
    } else if (action === "reset") {
      const data = z.object({ token: z.string().max(200), password }).parse(input);
      await rateLimit(`reset:${ip}`, 10, 60);
      const [t] = await sql`delete from reset_tokens where token_hash = ${sha(data.token)} and expires_at > now() returning user_id`;
      if (!t) throw new AppError("Tautan tidak valid atau sudah kedaluwarsa.");
      await sql`update users set password_hash = ${await hashPassword(data.password)} where id = ${t.user_id}`;
      await sql`delete from sessions where user_id = ${t.user_id}`;
    } else if (action === "password") {
      const me = await currentUser();
      if (!me) throw new AppError("Sesi berakhir.", 401);
      const data = z.object({ current: z.string().max(200), password }).parse(input);
      await rateLimit(`password:${me.id}`, 5, 15);
      const [u] = await sql`select password_hash from users where id = ${me.id}`;
      if (!(await verifyPassword(data.current, u.password_hash))) throw new AppError("Password saat ini salah.");
      await sql`update users set password_hash = ${await hashPassword(data.password)} where id = ${me.id}`;
      await sql`delete from sessions where user_id = ${me.id} and token_hash <> ${sha((await sessionToken())!)}`;
    } else throw new AppError("Tidak ditemukan.", 404);

    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
