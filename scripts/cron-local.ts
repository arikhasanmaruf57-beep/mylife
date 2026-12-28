// Penjadwal untuk pemakaian lokal: memanggil /api/cron setiap menit.
import { existsSync } from "node:fs";
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
const tick = async () => {
  try {
    const r = await fetch(`${process.env.APP_URL || "http://localhost:3000"}/api/cron`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    console.log(new Date().toLocaleTimeString("id-ID"), r.status, await r.text());
  } catch (e) { console.error((e as Error).message); }
};
await tick();
setInterval(tick, 60_000);
