"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useData, useFormat } from "@/components/client";
import { Card, Delete, Editor, Load, PageHead, Tabs } from "@/components/ui";
import { eventFields, repeatLabel } from "@/components/fields";
import { addDays, nthDate } from "@/lib/time";

const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const monday = (d: string) => addDays(d, -((new Date(d + "T00:00Z").getUTCDay() + 6) % 7));

export default function Calendar() {
  const f = useFormat();
  const [view, setView] = useState("Bulan");
  const [sel, setSel] = useState(f.today);
  const first = sel.slice(0, 7) + "-01";
  const from = view === "Bulan" ? monday(first) : view === "Minggu" ? monday(sel) : sel;
  const count = view === "Bulan" ? 42 : view === "Minggu" ? 7 : 1;
  const agenda = useData<any[]>(`agenda?from=${from}&to=${addDays(from, count - 1)}`);
  const events = useData<any[]>("data/events");
  const days = Array.from({ length: count }, (_, i) => addDays(from, i));
  const move = (n: number) => setSel(view === "Bulan" ? nthDate(first, "monthly", n) : addDays(sel, n * (view === "Minggu" ? 7 : 1)));
  const on = (d: string) => (agenda.data ?? []).filter((e) => e.at.startsWith(d));

  const list = (day: string) => {
    const items = on(day);
    if (!items.length) return <p className="muted small">Tidak ada jadwal.</p>;
    return <div className="list">{items.map((o) => {
      const e = events.data?.find((x) => x.id === o.id);
      return (
        <div className="item" key={o.id + o.at}>
          <b className="num small">{o.at.slice(11)}</b>
          <span className="grow">{o.title} {o.category && <span className="badge">{o.category}</span>}
            <br /><span className="muted small">{[o.location, e && repeatLabel(e.repeat), e?.note].filter(Boolean).join(" · ")}</span></span>
          {e && <><Editor resource="events" title="jadwal" fields={eventFields}
            row={{ ...e, starts_at: f.local(e.starts_at), ends_at: f.local(e.ends_at), remind_minutes: e.remind_minutes === null ? "" : String(e.remind_minutes) }} />
            <Delete resource="events" id={e.id} what={e.repeat === "none" ? e.title : `${e.title} (seluruh pengulangan)`} /></>}
        </div>
      );
    })}</div>;
  };

  return (
    <>
      <PageHead title="Kalender" sub={f.date(sel, view === "Bulan" ? { month: "long", year: "numeric" } : { day: "numeric", month: "long", year: "numeric" })}>
        <button className="btn icon" onClick={() => move(-1)} aria-label="Sebelumnya"><ChevronLeft size={16} /></button>
        <button className="btn" onClick={() => setSel(f.today)}>Hari ini</button>
        <button className="btn icon" onClick={() => move(1)} aria-label="Berikutnya"><ChevronRight size={16} /></button>
        <Editor key={sel} resource="events" title="jadwal" button="Jadwal" fields={eventFields} defaults={{ starts_at: `${sel}T08:00` }} />
      </PageHead>
      <Tabs value={view} set={setView} items={["Bulan", "Minggu", "Hari"]} />
      <Load q={agenda}>{() => (
        <>
          {view === "Bulan" && (
            <div className="calendar">
              {DAYS.map((d) => <div key={d} className="cal-name">{d}</div>)}
              {days.map((d) => (
                <button key={d} className={`cal-day ${d.slice(0, 7) !== sel.slice(0, 7) ? "out" : ""} ${d === sel ? "sel" : ""} ${d === f.today ? "today" : ""}`}
                  onClick={() => setSel(d)} aria-label={`${f.date(d)}, ${on(d).length} jadwal`}>
                  <span>{Number(d.slice(8))}</span>
                  {on(d).slice(0, 3).map((e) => <span className="chip" key={e.id + e.at}>{e.title}</span>)}
                  {on(d).length > 3 && <span className="small muted">+{on(d).length - 3}</span>}
                </button>
              ))}
            </div>
          )}
          {view === "Minggu" ? days.map((d) => <Card key={d} title={f.date(d, { weekday: "long", day: "numeric", month: "short" })}>{list(d)}</Card>)
            : <Card title={f.date(sel, { weekday: "long", day: "numeric", month: "long" })}>{list(sel)}</Card>}
        </>
      )}</Load>
    </>
  );
}
