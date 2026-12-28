"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Bell, BarChart3, Bot, CalendarDays, CheckSquare, LayoutDashboard, LogOut, Menu, MessageCircle, Moon, NotebookPen, Search, Settings, Target, Wallet, AlarmClock, Zap, Sparkles } from "lucide-react";
import type { User } from "@/lib/server/auth";
import { AppContext, api, changed, useData, useFormat, useRun, useApp } from "./client";
import { Form, Modal } from "./ui";
import { eventFields, noteFields, notePrepare, reminderFields, taskFields, taskPrepare, txFields } from "./fields";
import { Proposal } from "./proposal";

const NAV = [
  ["/", "Dashboard", LayoutDashboard], ["/finance", "Keuangan", Wallet], ["/calendar", "Kalender", CalendarDays],
  ["/tasks", "Tugas", CheckSquare], ["/reminders", "Pengingat", AlarmClock], ["/goals", "Target & Kebiasaan", Target],
  ["/notes", "Catatan", NotebookPen], ["/ai", "Asisten AI", Bot], ["/reports", "Analitik", BarChart3],
  ["/whatsapp", "WhatsApp", MessageCircle], ["/settings", "Pengaturan", Settings],
] as const;

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string; bad?: boolean }[]>([]);
  const [menu, setMenu] = useState(false);
  const path = usePathname();
  const toast = useCallback((msg: string, bad?: boolean) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    const dark = user.theme === "dark" || (user.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [user.theme]);

  return (
    <AppContext.Provider value={{ user, toast }}>
      <div className="shell">
        {menu && <div className="only-m" style={{ position: "fixed", inset: 0, background: "rgb(0 0 0/.4)", zIndex: 35 }} onClick={() => setMenu(false)} />}
        <nav className={`sidebar ${menu ? "open" : ""}`} aria-label="Menu utama">
          <div className="brand"><Sparkles size={18} color="var(--accent)" />MyLife AI</div>
          {NAV.map(([href, label, Icon]) => (
            <Link key={href} href={href} className={`nav-link ${path === href ? "on" : ""}`}><Icon size={17} />{label}</Link>
          ))}
        </nav>
        <div style={{ minWidth: 0 }}>
          <Topbar />
          <main className="stack">{children}</main>
        </div>
      </div>
      <nav className="bottomnav" aria-label="Menu bawah">
        {[NAV[0], NAV[1], NAV[7], NAV[3]].map(([href, label, Icon]) => (
          <Link key={href} href={href} className={path === href ? "on" : ""}><Icon size={20} />{label === "Asisten AI" ? "AI" : label}</Link>
        ))}
        <button onClick={() => setMenu(true)}><Menu size={20} />Menu</button>
      </nav>
      <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.bad ? "bad" : ""}`}>{t.msg}</div>)}</div>
    </AppContext.Provider>
  );
}

function Topbar() {
  const { user, toast } = useApp();
  const router = useRouter();
  const run = useRun();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [bell, setBell] = useState(false);
  const [capture, setCapture] = useState(false);
  const f = useFormat();
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const search = useData<any[]>(term ? `search?q=${encodeURIComponent(term)}` : null);
  const notes = useData<{ reminders: any[]; events: any[] }>("notifications");
  const due = notes.data?.reminders ?? [];

  useEffect(() => { const t = setInterval(() => notes.reload(), 60_000); return () => clearInterval(t); }, [notes.reload]);
  useEffect(() => {
    if (!user.notify.browser || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const r of due) {
      if (new Date(r.at).getTime() > Date.now()) continue;
      const key = `notified:${r.id}:${r.at}`;
      try { if (localStorage.getItem(key)) continue; localStorage.setItem(key, "1"); } catch { continue; }
      new Notification("Pengingat MyLife AI", { body: r.title });
    }
  }, [due, user.notify.browser]);

  return (
    <header className="topbar">
      <div className="search">
        <Search size={15} style={{ position: "absolute", left: 11, top: 13 }} className="muted" />
        <input className="input" style={{ paddingLeft: 34 }} placeholder="Cari semua data..." aria-label="Pencarian global"
          value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} />
        {q && term && (
          <div className="popover list">
            {search.error ? <p className="neg small">{search.error}</p> : !search.data ? <p className="muted small">Mencari...</p>
              : !search.data.length ? <p className="muted small">Tidak ditemukan.</p>
              : search.data.map((r, i) => (
                <button key={i} className="item btn ghost" style={{ justifyContent: "flex-start" }} onClick={() => { setQ(""); router.push(r.href); }}>
                  <span className="badge">{r.type}</span><span className="grow" style={{ textAlign: "left" }}>{r.title || "(tanpa catatan)"}</span>
                </button>
              ))}
          </div>
        )}
      </div>
      <button className="btn" onClick={() => setCapture(true)} aria-label="Quick Capture"><Zap size={16} /><span className="hide-m">Quick Capture</span></button>
      <div style={{ position: "relative" }}>
        <button className="btn ghost icon" onClick={() => setBell(!bell)} aria-label={`Notifikasi (${due.length})`}>
          <Bell size={18} />{due.length > 0 && <span className="badge danger" style={{ position: "absolute", top: -2, right: -4 }}>{due.length}</span>}
        </button>
        {bell && (
          <div className="popover right list">
            {!due.length && !notes.data?.events.length && <p className="muted small">Tidak ada notifikasi.</p>}
            {due.map((r) => <Link key={r.id} href="/reminders" className="item" onClick={() => setBell(false)}><AlarmClock size={15} /><span className="grow">{r.title}<br /><span className="muted small">{f.time(r.at)}</span></span></Link>)}
            {notes.data?.events.map((e) => <Link key={e.id + e.at} href="/calendar" className="item" onClick={() => setBell(false)}><CalendarDays size={15} /><span className="grow">{e.title}<br /><span className="muted small">Hari ini {e.at.slice(11)}</span></span></Link>)}
          </div>
        )}
      </div>
      <button className="btn ghost icon hide-m" aria-label="Ganti tema" onClick={() => run(async () => {
        await api("settings", "POST", { theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" });
        router.refresh();
      })}><Moon size={17} /></button>
      <Link href="/settings" className="btn ghost" aria-label="Profil"><span className="badge accent">{user.name.slice(0, 1).toUpperCase() || "?"}</span><span className="hide-m">{user.name.split(" ")[0]}</span></Link>
      <button className="btn ghost icon" aria-label="Keluar" onClick={async () => {
        try { await api("auth/logout", "POST", {}); location.href = "/login"; } catch (e) { toast((e as Error).message, true); }
      }}><LogOut size={17} /></button>
      {capture && <Capture onClose={() => { setCapture(false); changed(); }} />}
    </header>
  );
}

export type Kind = "Transaksi" | "Jadwal" | "Tugas" | "Catatan" | "Pengingat";

// Form tambah cepat: dipakai Quick Capture dan Quick Actions di dashboard.
export function QuickForm({ kind, text = "", onDone }: { kind: Kind; text?: string; onDone: () => void }) {
  const run = useRun();
  const f = useFormat();
  const wallets = useData<any[]>(kind === "Transaksi" ? "data/wallets" : null);
  const cats = useData<any[]>(kind === "Transaksi" ? "data/categories" : null);
  const cfg = {
    Transaksi: { resource: "transactions", fields: txFields(wallets.data ?? [], cats.data ?? []), initial: { date: f.today, note: text }, prepare: undefined },
    Jadwal: { resource: "events", fields: eventFields, initial: { title: text }, prepare: undefined },
    Tugas: { resource: "tasks", fields: taskFields, initial: { title: text }, prepare: taskPrepare() },
    Catatan: { resource: "notes", fields: noteFields, initial: { title: text.slice(0, 200), content: text }, prepare: notePrepare },
    Pengingat: { resource: "reminders", fields: reminderFields, initial: { title: text }, prepare: undefined },
  }[kind];
  if (kind === "Transaksi" && (!wallets.data || !cats.data)) return <div className="skeleton" />;
  return <Form fields={cfg.fields} initial={cfg.initial} submit={async (v) => {
    await api(`data/${cfg.resource}`, "POST", cfg.prepare ? cfg.prepare(v) : v);
    await run(async () => {}, `${kind} tersimpan`);
    onDone();
  }} />;
}

function Capture({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<Kind | null>(null);
  const [result, setResult] = useState<{ reply: string; actions: any[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useApp();
  return (
    <Modal title="Quick Capture" onClose={onClose}>
      {kind ? <><button className="btn ghost" onClick={() => setKind(null)}>← Kembali</button><QuickForm kind={kind} text={text} onDone={onClose} /></> : (
        <>
          <textarea className="input" rows={3} autoFocus value={text} onChange={(e) => setText(e.target.value)}
            placeholder="mis. makan siang 25 ribu, atau besok jam 8 ingatkan kerjakan tugas" />
          <button className="btn primary" disabled={!text.trim() || busy} onClick={async () => {
            setBusy(true); setResult(null);
            try { setResult(await api("chat", "POST", { message: text.trim() })); } catch (e) { toast((e as Error).message, true); }
            setBusy(false);
          }}>{busy ? "Menganalisis..." : "Kenali dengan AI"}</button>
          {result && <><p>{result.reply}</p>{result.actions.map((a) => <Proposal key={a.id} action={a} />)}</>}
          <p className="muted small">Atau simpan manual sebagai:</p>
          <div className="row">{(["Catatan", "Tugas", "Jadwal", "Pengingat", "Transaksi"] as Kind[]).map((k) => <button key={k} className="btn" onClick={() => setKind(k)}>{k}</button>)}</div>
        </>
      )}
    </Modal>
  );
}
