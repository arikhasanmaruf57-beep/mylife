import { readFileSync, existsSync } from "node:fs";
import postgres from "postgres";

for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL belum diisi (lihat .env.example)");
const sql = postgres(url, { prepare: false, onnotice: () => {} });
await sql.unsafe(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
await sql.end();
console.log("Skema database siap.");
