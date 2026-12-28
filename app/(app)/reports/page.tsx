"use client";
import { useState } from "react";
import { api, useData, useFormat, useRun } from "@/components/client";
import { Bars, Card, Load, PageHead, Progress, Stat, Tabs } from "@/components/ui";
import { addDays } from "@/lib/time";

export default function Reports() {
  const f = useFormat();
  const run = useRun();
  const [tab, setTab] = useState("Bulanan");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const from = tab === "Mingguan" ? addDays(f.today, -6) : f.today.slice(0, 7) + "-01";
  const q = useData(`reports?from=${from}&to=${f.today}`);
  return (
    <>
      <PageHead title="Analitik" sub={`${f.date(from)} sampai ${f.date(f.today)}`} />
      <Tabs value={tab} set={setTab} items={["Bulanan", "Mingguan"]} />
      <Card title="Weekly Review" action={<button className="btn" disabled={busy} onClick={async () => {
        setBusy(true); await run(async () => setText((await api("briefing", "POST", { kind: "weekly", refresh: !!text })).content)); setBusy(false);
      }}>{busy ? "Menyusun…" : "Buat dengan AI"}</button>}>
        <p className={text ? "" : "muted small"} style={{ whiteSpace: "pre-wrap" }}>{text || "Ringkasan 7 hari terakhir: aktivitas, keuangan, target, dan produktivitas."}</p>
      </Card>
      <Load q={q}>{(d) => (
        <>
          <div className="stats">
            <Stat label="Pemasukan" value={f.money(d.finance.income)} tone="pos" />
            <Stat label="Pengeluaran" value={f.money(d.finance.expense)} tone="neg" />
            <Stat label="Tugas selesai" value={d.tasks.completed} />
            <Stat label="Tugas masih terbuka" value={d.tasks.open} />
          </div>
          <div className="grid">
            <Card title="Pemasukan per hari"><Bars format={f.money} data={d.finance.daily.map((x: any) => ({ label: f.date(x.date, { day: "numeric", month: "short" }), a: x.income }))} /></Card>
            <Card title="Pengeluaran per hari"><Bars format={f.money} data={d.finance.daily.map((x: any) => ({ label: f.date(x.date, { day: "numeric", month: "short" }), a: x.expense }))} /></Card>
            <Card title="Kategori pengeluaran terbesar">
              {!d.finance.byCategory.length && <div className="state">Belum ada pengeluaran.</div>}
              <div className="stack">{d.finance.byCategory.map((c: any) => <div key={c.name} className="stack" style={{ gap: 6 }}><div className="between small"><span>{c.name}</span><span className="num muted">{f.money(c.total)}</span></div><Progress value={c.total} max={d.finance.expense} /></div>)}</div>
            </Card>
            <Card title={tab === "Bulanan" ? "Perkembangan anggaran" : "Anggaran (dipakai 7 hari ini)"}>
              {!d.finance.budgets.length && <div className="state">Belum ada anggaran.</div>}
              <div className="stack">{d.finance.budgets.map((b: any) => <div key={b.id} className="stack" style={{ gap: 6 }}><div className="between small"><span>{b.name}</span><span className="num muted">{f.money(b.spent)} / {f.money(b.amount)}</span></div><Progress value={b.spent} max={b.amount} danger /></div>)}</div>
            </Card>
            <Card title="Produktivitas: tugas selesai per hari"><Bars format={(n) => `${n} tugas`} data={d.completedDaily.map((x: any) => ({ label: f.date(x.date, { day: "numeric", month: "short" }), a: x.n }))} /></Card>
            <Card title="Kebiasaan & target">
              {!d.habits.length && !d.goals.length && <div className="state">Belum ada data.</div>}
              <div className="list">
                {d.habits.map((h: any) => <div className="item" key={h.name}><span className="grow">{h.name}</span><span className="muted small">{h.done}× · streak {h.current}</span></div>)}
                {d.goals.map((g: any) => <div className="item" key={g.id}><span className="grow">{g.title}</span><span className="muted small">{Math.round((g.progress_value / g.target_value) * 100)}%</span></div>)}
              </div>
            </Card>
          </div>
        </>
      )}</Load>
    </>
  );
}
