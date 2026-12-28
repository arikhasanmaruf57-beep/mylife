// Fungsi tanggal yang dipakai server dan klien. Tanggal = "YYYY-MM-DD", waktu lokal = "YYYY-MM-DDTHH:mm".
export type Repeat = "none" | "daily" | "weekly" | "monthly" | "yearly";

export function localParts(date: Date, tz: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(date).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export const today = (tz: string, now = new Date()) => localParts(now, tz).slice(0, 10);

export function zonedToUtc(local: string, tz: string): Date {
  const wanted = Date.parse(local.slice(0, 16) + ":00Z");
  if (Number.isNaN(wanted)) throw new Error("Waktu tidak valid");
  let guess = wanted;
  for (let i = 0; i < 2; i++) guess += wanted - Date.parse(localParts(new Date(guess), tz) + ":00Z");
  return new Date(guess);
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Tanggal ke-n dari deret berulang. Dihitung dari jangkar agar tanggal 31 tidak "bergeser" permanen.
export function nthDate(anchor: string, repeat: Repeat, n: number): string {
  if (repeat === "none") return anchor;
  if (repeat === "daily") return addDays(anchor, n);
  if (repeat === "weekly") return addDays(anchor, 7 * n);
  const [y, m, d] = anchor.split("-").map(Number);
  const months = y * 12 + (m - 1) + (repeat === "monthly" ? n : 12 * n);
  const ny = Math.floor(months / 12), nm = months % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

export function nextDate(anchor: string, repeat: Repeat, after: string): string {
  let n = 0;
  while (nthDate(anchor, repeat, n) <= after) n++;
  return nthDate(anchor, repeat, n);
}

// Semua kejadian (waktu lokal) dalam rentang tanggal [from, to].
export function occurrences(startLocal: string, repeat: Repeat, from: string, to: string, until?: string | null) {
  const anchor = startLocal.slice(0, 10), time = startLocal.slice(10);
  if (repeat === "none") return anchor >= from && anchor <= to ? [startLocal] : [];
  const end = until && until < to ? until : to;
  const out: string[] = [];
  for (let n = 0; n < 20000; n++) {
    const day = nthDate(anchor, repeat, n);
    if (day > end) break;
    if (day >= from) out.push(day + time);
  }
  return out;
}

export function nextOccurrence(at: Date, repeat: Repeat, tz: string, after: Date): Date {
  const local = localParts(at, tz);
  let n = 1, next = at;
  while (next <= after && n < 20000) next = zonedToUtc(nthDate(local.slice(0, 10), repeat, n++) + local.slice(10), tz);
  return next;
}

export function streak(dates: string[], todayStr: string) {
  const set = new Set(dates);
  let current = 0, day = set.has(todayStr) ? todayStr : addDays(todayStr, -1);
  while (set.has(day)) { current++; day = addDays(day, -1); }
  let best = 0, run = 0, prev = "";
  for (const d of [...set].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best };
}
