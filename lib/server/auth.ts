import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { db } from "./db";
import { AppError } from "./http";

const scrypt = promisify(_scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
export const COOKIE = "mylife_session";
const DAYS = 30;

export type User = {
  id: string; email: string; name: string; timezone: string; currency: string;
  theme: "light" | "dark" | "system"; whatsapp_number: string | null; profile_done: boolean;
  ai_access: Record<string, boolean>; notify: { browser: boolean; whatsapp: boolean };
};

export const sha = (v: string) => createHash("sha256").update(v).digest("hex");

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scrypt(password, salt, 64)).toString("hex")}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const got = await scrypt(password, Buffer.from(salt, "hex"), 64);
  return timingSafeEqual(got, Buffer.from(hash, "hex"));
}

export async function rateLimit(key: string, max: number, minutes: number) {
  const [r] = await db()`
    insert into rate_limits (key, hits, reset_at) values (${key}, 1, now() + make_interval(mins => ${minutes}))
    on conflict (key) do update set
      hits = case when rate_limits.reset_at < now() then 1 else rate_limits.hits + 1 end,
      reset_at = case when rate_limits.reset_at < now() then excluded.reset_at else rate_limits.reset_at end
    returning hits`;
  if (r.hits > max) throw new AppError("Terlalu banyak percobaan. Coba lagi beberapa saat.", 429);
}

export async function startSession(userId: string, userAgent: string) {
  const token = randomBytes(32).toString("base64url");
  await db()`insert into sessions (token_hash, user_id, user_agent, expires_at)
    values (${sha(token)}, ${userId}, ${userAgent.slice(0, 200)}, now() + make_interval(days => ${DAYS}))`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: DAYS * 86400,
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
  });
}

export async function sessionToken() {
  return (await cookies()).get(COOKIE)?.value;
}

export async function currentUser(): Promise<User | null> {
  const token = await sessionToken();
  if (!token) return null;
  const [u] = await db()`
    select u.id, u.email, u.name, u.timezone, u.currency, u.theme, u.whatsapp_number, u.profile_done, u.ai_access, u.notify
    from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${sha(token)} and s.expires_at > now()`;
  return (u as User) ?? null;
}

const DEFAULT_CATEGORIES = {
  expense: ["Makan", "Transportasi", "Tagihan", "Belanja", "Pendidikan", "Kesehatan", "Hiburan", "Lainnya"],
  income: ["Gaji", "Uang Saku", "Usaha", "Hadiah", "Lainnya"],
};

export async function createUser(email: string, password: string, name: string) {
  const hash = await hashPassword(password);
  return db().begin(async (sql) => {
    const [u] = await sql`insert into users (email, password_hash, name) values (${email}, ${hash}, ${name}) returning id`;
    await sql`insert into wallets (user_id, name, kind) values (${u.id}, 'Tunai', 'cash')`;
    for (const [type, names] of Object.entries(DEFAULT_CATEGORIES))
      for (const n of names) await sql`insert into categories (user_id, name, type) values (${u.id}, ${n}, ${type})`;
    return u.id as string;
  });
}
