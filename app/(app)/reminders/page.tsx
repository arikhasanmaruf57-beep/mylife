"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { api, useData, useFormat, useRun } from "@/components/client";
import { Card, Delete, Editor, Load, PageHead, Tabs } from "@/components/ui";
import { reminderFields, repeatLabel } from "@/components/fields";

export default function Reminders() {
  const f = useFormat();
  const run = useRun();
  const [tab, setTab] = useState("Aktif");
  const rows = useData<any[]>("data/reminders");
  const log = useData<any[]>("data/reminder_log");
  return (
    <>
      <PageHead title="Pengingat"><Editor resource="reminders" title="pengingat" button="Pengingat" fields={reminderFields} /></PageHead>
      <Tabs value={tab} set={setTab} items={["Aktif", "Selesai", "Riwayat"]} />
      <Card>
        {tab === "Riwayat" ? (
          <Load q={log} empty="Belum ada riwayat.">{(data) => <div className="list">{data.map((r: any) => <div className="item" key={r.id}><span className="badge">{r.action}</span><span className="grow">{r.title}</span><span className="muted small">{f.time(r.at)}</span></div>)}</div>}</Load>
        ) : (
          <Load q={rows}>{(data) => {
            const list = data.filter((r: any) => (r.status === "active") === (tab === "Aktif"));
            if (!list.length) return <div className="state">{tab === "Aktif" ? "Tidak ada pengingat aktif." : "Belum ada yang selesai."}</div>;
            return <div className="list">{list.map((r: any) => {
              const at = r.snoozed_until ?? r.remind_at;
              return (
                <div className="item" key={r.id} style={{ flexWrap: "wrap" }}>
                  {r.status === "active" && <button className="btn icon" aria-label="Tandai selesai" onClick={() => run(() => api(`do/reminders/${r.id}/done`, "POST", {}), r.repeat === "none" ? "Selesai" : "Dijadwalkan ke periode berikutnya")}><Check size={16} /></button>}
                  <span className="grow">{r.title} {r.category && <span className="badge">{r.category}</span>}
                    <br /><span className="muted small">{f.time(at)} {repeatLabel(r.repeat)} {r.snoozed_until && "· ditunda"} {r.status === "active" && new Date(at) < new Date() && <span className="badge danger">Terlewat</span>}</span></span>
                  {r.status === "active" && (
                    <select className="input" style={{ width: 130 }} aria-label="Tunda" value="" onChange={(e) => run(() => api(`do/reminders/${r.id}/snooze`, "POST", { minutes: e.target.value }), "Pengingat ditunda")}>
                      <option value="" disabled>Tunda…</option><option value="10">10 menit</option><option value="60">1 jam</option><option value="1440">Besok</option>
                    </select>
                  )}
                  <Editor resource="reminders" title="pengingat" fields={reminderFields} row={{ ...r, remind_at: f.local(r.remind_at) }} />
                  <Delete resource="reminders" id={r.id} what={r.title} />
                </div>
              );
            })}</div>;
          }}</Load>
        )}
      </Card>
    </>
  );
}
