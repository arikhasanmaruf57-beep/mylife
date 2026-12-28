"use client";
import { useState } from "react";
import { api, useData, useFormat, useRun } from "@/components/client";
import { Card, Delete, Editor, Load, PageHead, Progress, Tabs } from "@/components/ui";
import { PRIORITY, STATUS, taskFields, taskPrepare } from "@/components/fields";

export default function Tasks() {
  const f = useFormat();
  const run = useRun();
  const [view, setView] = useState("Daftar");
  const [q, setQ] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(location.search).get("q") ?? ""));
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const rows = useData<any[]>(`data/tasks${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  const patch = (t: any, data: object) => run(() => api(`data/tasks/${t.id}`, "PATCH", data));

  const item = (t: any) => {
    const done = t.subtasks.filter((s: any) => s.done).length;
    return (
      <div className="item" key={t.id} style={{ alignItems: "flex-start" }}>
        <input type="checkbox" style={{ width: 18, height: 18, marginTop: 3 }} aria-label={`Selesaikan ${t.title}`} checked={t.status === "done"} onChange={(e) => patch(t, { status: e.target.checked ? "done" : "todo" })} />
        <div className="grow stack" style={{ gap: 6 }}>
          <span style={{ textDecoration: t.status === "done" ? "line-through" : "none" }}>{t.title}</span>
          <div className="row small muted">
            <span className={`badge ${t.priority === "high" ? "danger" : t.priority === "medium" ? "warn" : ""}`}>{PRIORITY.find((p) => p[0] === t.priority)?.[1]}</span>
            {t.due_date && <span className={t.status !== "done" && t.due_date < f.today ? "neg" : ""}>Tenggat {f.date(t.due_date)}</span>}
            {t.category && <span className="badge">{t.category}</span>}
          </div>
          {t.description && <p className="small muted">{t.description}</p>}
          {t.subtasks.length > 0 && (
            <>
              <Progress value={done} max={t.subtasks.length} />
              {t.subtasks.map((s: any, i: number) => (
                <label className="check small" key={i}><input type="checkbox" checked={s.done} onChange={() => patch(t, { subtasks: t.subtasks.map((x: any, j: number) => (j === i ? { ...x, done: !x.done } : x)) })} />{s.title}</label>
              ))}
            </>
          )}
          <div className="row">
            <select className="input" style={{ width: 140, minHeight: 32, padding: "2px 8px" }} aria-label="Status" value={t.status} onChange={(e) => patch(t, { status: e.target.value })}>
              {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <Editor resource="tasks" title="tugas" fields={taskFields} prepare={taskPrepare(t)} row={{ ...t, subtasks_text: t.subtasks.map((s: any) => s.title).join("\n") }} />
            <Delete resource="tasks" id={t.id} what={t.title} />
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <PageHead title="Tugas"><Editor resource="tasks" title="tugas" button="Tugas" fields={taskFields} prepare={taskPrepare()} /></PageHead>
      <Tabs value={view} set={setView} items={["Daftar", "Kanban"]} />
      <div className="row">
        <input className="input" style={{ maxWidth: 260 }} type="search" placeholder="Cari tugas" aria-label="Cari tugas" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ width: 160 }} aria-label="Filter prioritas" value={priority} onChange={(e) => setPriority(e.target.value)}><option value="">Semua prioritas</option>{PRIORITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {view === "Daftar" && <select className="input" style={{ width: 160 }} aria-label="Filter status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Semua status</option>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
      </div>
      <Load q={rows}>{(data) => {
        const list = data.filter((t: any) => (!priority || t.priority === priority) && (view === "Kanban" || !status || t.status === status));
        if (view === "Daftar") return <Card>{list.length ? <div className="list">{list.map(item)}</div> : <div className="state">Tidak ada tugas.</div>}</Card>;
        return (
          <div className="kanban">
            {STATUS.map(([v, label]) => {
              const col = list.filter((t: any) => t.status === v);
              return (
                <div key={v} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const t = data.find((x: any) => x.id === e.dataTransfer.getData("text")); if (t && t.status !== v) patch(t, { status: v }); }}>
                  <Card title={`${label} (${col.length})`}>
                    <div className="list" style={{ minHeight: 60 }}>{col.map((t: any) => <div key={t.id} draggable onDragStart={(e) => e.dataTransfer.setData("text", t.id)}>{item(t)}</div>)}</div>
                  </Card>
                </div>
              );
            })}
          </div>
        );
      }}</Load>
    </>
  );
}
