import { existsSync } from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
import postgres from "postgres";

for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error("Pakai: npm run reset-password -- email@anda.com PasswordBaruMin8");
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_URL!, { prepare: false });
const salt = randomBytes(16);
const hash = `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
const [u] = await sql`update users set password_hash = ${hash} where email = ${email.toLowerCase()} returning id`;
if (u) await sql`delete from sessions where user_id = ${u.id}`;
await sql.end();
console.log(u ? "Password diubah." : "Email tidak ditemukan.");
