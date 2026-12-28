"use client";
import { useState } from "react";
import { api, useData, useFormat, useRun } from "@/components/client";
import { Card, Delete, Editor, Form, Load, Modal, PageHead, Progress, Tabs, type Field } from "@/components/ui";
import { opts } from "@/components/fields";
import { addDays } from "@/lib/time";

const PERIOD: [string, string][] = [["daily", "Harian"], ["weekly", "Mingguan"], ["monthly", "Bulanan"], ["long", "Jangka panjang"]];

export default function Goals() {
  const f = useFormat();
  const run = useRun();
  const [tab, setTab] = useState("Target");
  const goals = useData<any[]>("data/goals");
  const habits = useData<any[]>("data/habits");
  const wallets = useData<any[]>("data/wallets");
  const [edit, setEdit] = useState<any>(null);
  const fields: Field[] = [
    { name: "title", label: "Nama target", required: true },
    { name: "period", label: "Periode", type: "select", options: PERIOD },
    { name: "target_value", label: "Nilai target", type: "number", required: true },
    { name: "unit", label: "Satuan (mis. halaman, km, Rp)" },
    { name: "wallet_id", label: "Target keuangan: ikuti saldo dompet", type: "select", options: opts(wallets.data, "Tidak (isi progres manual)") },
    { name: "deadline", label: "Tenggat", type: "date" },
  ];
  const habitFields: Field[] = [{ name: "name", label: "Nama kebiasaan", required: true }];
  const week = Array.from({ length: 7 }, (_, i) => addDays(f.today, i - 6));
  return (
    <>
      <PageHead title="Target & Kebiasaan">
        {tab === "Kebiasaan" ? <Editor resource="habits" title="kebiasaan" button="Kebiasaan" fields={habitFields} />
          : <Editor resource="goals" title="target" button="Target" fields={fields} />}
      </PageHead>
      <Tabs value={tab} set={setTab} items={["Target", "Kebiasaan", "Pencapaian"]} />
      {tab === "Kebiasaan" ? (
        <Load q={habits} empty="Belum ada kebiasaan. Mulai dari satu yang kecil.">{(data) => <div className="grid">{data.map((h: any) => (
          <Card key={h.id} title={h.name} action={<div><Editor resource="habits" title="kebiasaan" fields={habitFields} row={h} /><Delete resource="habits" id={h.id} what={h.name} /></div>}>
            <div className="dots">{week.map((d) => (
              <button key={d} className={`dot ${h.dates.includes(d) ? "on" : ""}`} aria-pressed={h.dates.includes(d)} aria-label={`${h.name} ${f.date(d)}`}
                onClick={() => run(() => api(`do/habits/${h.id}/toggle`, "POST", { date: d }))}>{f.date(d, { weekday: "short" })}<br />{Number(d.slice(8))}</button>
            ))}</div>
            <p className="small muted" style={{ marginTop: 10 }}>Streak {h.current} hari · terbaik {h.best} hari · konsistensi 30 hari {h.rate30}%</p>
          </Card>
        ))}</div>}</Load>
      ) : (
        <Load q={goals}>{(data) => {
          const list = data.filter((g: any) => (g.progress_value >= g.target_value) === (tab === "Pencapaian"));
          if (!list.length) return <div className="state">{tab === "Target" ? "Belum ada target aktif." : "Belum ada target yang tercapai."}</div>;
          return <div className="grid">{list.map((g: any) => (
            <Card key={g.id} title={g.title} action={<div><Editor resource="goals" title="target" fields={fields} row={g} /><Delete resource="goals" id={g.id} what={g.title} /></div>}>
              <div className="stack" style={{ gap: 8 }}>
                <div className="row small muted"><span className="badge">{PERIOD.find((p) => p[0] === g.period)?.[1]}</span>{g.deadline && <span>sampai {f.date(g.deadline)}</span>}</div>
                <b className="num">{g.progress_value.toLocaleString("id-ID")} / {g.target_value.toLocaleString("id-ID")} {g.unit}</b>
                <Progress value={g.progress_value} max={g.target_value} />
                {!g.wallet_id && <button className="btn" onClick={() => setEdit(g)}>Perbarui progres</button>}
              </div>
            </Card>
          ))}</div>;
        }}</Load>
      )}
      {edit && (
        <Modal title={`Progres: ${edit.title}`} onClose={() => setEdit(null)}>
          <Form initial={edit} fields={[{ name: "current_value", label: "Capaian saat ini", type: "number", required: true }]}
            submit={async (v) => { await api(`do/goals/${edit.id}/progress`, "POST", v); setEdit(null); await run(async () => {}, "Progres disimpan"); }} />
        </Modal>
      )}
    </>
  );
}
