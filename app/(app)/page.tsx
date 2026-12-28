"use client";
import Link from "next/link";
import { useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { api, useApp, useData, useFormat, useRun } from "@/components/client";
import { Bars, Card, Load, Modal, PageHead, Progress, Stat } from "@/components/ui";
import { QuickForm, type Kind } from "@/components/shell";

export default function Dashboard() {
  const { user } = useApp();
  const f = useFormat();
  const q = useData("dashboard");
  const [kind, setKind] = useState<Kind | null>(null);
  const hour = Number(f.local(new Date().toISOString()).slice(11, 13));
  const greet = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
  return (
    <>
      <PageHead title={`${greet}, ${user.name.split(" ")[0]}`} sub={f.date(f.today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />
      <div className="row" aria-label="Aksi cepat">
        {(["Transaksi", "Jadwal", "Tugas", "Catatan", "Pengingat"] as Kind[]).map((k) => <button key={k} className="btn" onClick={() => setKind(k)}><Plus size={15} />{k}</button>)}
      </div>
      {kind && <Modal title={`Tambah ${kind.toLowerCase()}`} onClose={() => setKind(null)}><QuickForm kind={kind} onDone={() => setKind(null)} /></Modal>}
      <Load q={q}>{(d) => (
        <>
          <div className="stats">
            <Stat label="Total saldo" value={f.money(d.balance)} />
            <Stat label="Pemasukan bulan ini" value={f.money(d.income)} tone="pos" />
            <Stat label="Pengeluaran bulan ini" value={f.money(d.expense)} tone="neg" />
            <Stat label="Sisa anggaran" value={d.budgetLeft === null ? <Link href="/finance" className="small muted">Atur anggaran →</Link> : f.money(d.budgetLeft)} />
          </div>
          <Briefing />
          {d.suggestions.length > 0 && <Card title="Perlu perhatian"><div className="list">{d.suggestions.map((s: string) => <div className="item" key={s}>{s}</div>)}</div></Card>}
          <div className="grid">
            <Card title="Keuangan 14 hari" action={<span className="small muted">masuk vs keluar</span>}>
              <Bars format={f.money} data={d.trend.map((t: any) => ({ label: f.date(t.date, { day: "numeric", month: "short" }), a: t.income, b: t.expense }))} />
            </Card>
            <Mini title="Agenda hari ini" href="/calendar" empty="Tidak ada agenda hari ini." rows={d.agenda.map((e: any) => [e.id + e.at, e.title, e.at.slice(11)])} />
            <Mini title={`Tugas belum selesai (${d.counts.open})`} href="/tasks" empty="Semua tugas sudah beres." rows={d.tasks.map((t: any) => [t.id, t.title, f.date(t.due_date, { day: "numeric", month: "short" })])} />
            <Mini title="Pengingat terdekat" href="/reminders" empty="Belum ada pengingat." rows={d.reminders.map((r: any) => [r.id, r.title, f.time(r.at)])} />
            {d.bills.length > 0 && <Mini title="Tagihan jatuh tempo" href="/finance" empty="" rows={d.bills.map((b: any) => [b.id, b.name, `${f.money(b.amount)} · ${f.date(b.next_date, { day: "numeric", month: "short" })}`])} />}
            <Card title="Progress target" action={<Link href="/goals" className="small muted">Semua →</Link>}>
              {!d.goals.length && <div className="state">Belum ada target.</div>}
              <div className="stack">{d.goals.map((g: any) => <div key={g.id} className="stack" style={{ gap: 6 }}><div className="between small"><span>{g.title}</span><span className="muted">{Math.round((g.progress_value / g.target_value) * 100)}%</span></div><Progress value={g.progress_value} max={g.target_value} /></div>)}</div>
            </Card>
            <Mini title="Aktivitas terbaru" empty="Belum ada aktivitas." rows={d.activity.map((a: any, i: number) => [i, a.title, `${a.kind} · ${f.time(a.at)}`])} />
          </div>
        </>
      )}</Load>
    </>
  );
}

function Mini({ title, rows, empty, href }: { title: string; rows: [string | number, string, string][]; empty: string; href?: string }) {
  return (
    <Card title={title} action={href && <Link href={href} className="small muted">Buka →</Link>}>
      {!rows.length ? <div className="state">{empty}</div> : <div className="list">{rows.map(([k, a, b]) => <div className="item" key={k}><span className="grow">{a}</span><span className="muted small">{b}</span></div>)}</div>}
    </Card>
  );
}

function Briefing() {
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useRun();
  const load = async (refresh: boolean) => {
    setBusy(true);
    await run(async () => setContent((await api("briefing", "POST", { kind: "daily", refresh })).content));
    setBusy(false);
  };
  return (
    <Card title="AI Daily Briefing" action={<button className="btn" disabled={busy} onClick={() => load(!!content)}><RefreshCw size={14} />{busy ? "Menyusun..." : content ? "Perbarui" : "Tampilkan"}</button>}>
      <p className={content ? "" : "muted small"} style={{ whiteSpace: "pre-wrap" }}>{content || "Ringkasan hari ini disusun Gemini dari data Anda yang diizinkan."}</p>
    </Card>
  );
}
