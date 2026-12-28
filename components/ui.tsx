"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { api, useRun } from "./client";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-label={title}>
      <div className="dialog-body">
        <div className="between"><h2>{title}</h2><button type="button" className="btn ghost icon" onClick={onClose} aria-label="Tutup"><X size={18} /></button></div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirm({ text, label = "Hapus", onYes, onClose }: { text: string; label?: string; onYes: () => Promise<unknown>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Konfirmasi" onClose={onClose}>
      <p>{text}</p>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button className="btn" onClick={onClose}>Batal</button>
        <button className="btn danger" disabled={busy} onClick={async () => { setBusy(true); await onYes(); onClose(); }}>{label}</button>
      </div>
    </Modal>
  );
}

export type Field = {
  name: string; label: string;
  type?: "text" | "number" | "date" | "datetime-local" | "textarea" | "select" | "checkbox" | "email" | "password";
  options?: [string, string][]; required?: boolean; default?: unknown;
  show?: (v: Record<string, any>) => boolean;
};

export function Form({ fields, initial, submit, label = "Simpan", extra }: {
  fields: Field[]; initial?: Record<string, any>; submit: (v: Record<string, any>) => Promise<unknown>; label?: string; extra?: ReactNode;
}) {
  const [v, setV] = useState<Record<string, any>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, initial?.[f.name] ?? f.default ?? (f.type === "checkbox" ? false : f.type === "select" ? (f.options?.[0]?.[0] ?? "") : "")])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      try { await submit(v); } catch (err) { setError((err as Error).message); }
      setBusy(false);
    }}>
      {fields.filter((f) => !f.show || f.show(v)).map((f) => {
        const set = (value: unknown) => setV((old) => ({ ...old, [f.name]: value }));
        const common = { className: "input", name: f.name, required: f.required, value: v[f.name] ?? "", onChange: (e: any) => set(e.target.value) };
        if (f.type === "checkbox")
          return <label key={f.name} className="check"><input type="checkbox" checked={!!v[f.name]} onChange={(e) => set(e.target.checked)} />{f.label}</label>;
        return (
          <label key={f.name} className="field">
            {f.label}
            {f.type === "textarea" ? <textarea {...common} rows={4} />
              : f.type === "select" ? <select {...common}>{f.options!.map(([val, text]) => <option key={val} value={val}>{text}</option>)}</select>
              : <input {...common} type={f.type ?? "text"} step={f.type === "number" ? "any" : undefined} inputMode={f.type === "number" ? "decimal" : undefined} />}
          </label>
        );
      })}
      {extra}
      {error && <p className="neg small" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>{busy ? "Memproses..." : label}</button>
    </form>
  );
}

// Tombol tambah / ubah / hapus untuk satu resource.
export function Editor({ resource, fields, row, title, defaults, prepare, button }: {
  resource: string; fields: Field[]; row?: Record<string, any>; title: string; defaults?: Record<string, any>;
  prepare?: (v: Record<string, any>) => Record<string, any>; button?: string;
}) {
  const [open, setOpen] = useState(false);
  const run = useRun();
  return (
    <>
      {row
        ? <button className="btn ghost icon" onClick={() => setOpen(true)} aria-label={`Ubah ${title}`}><Pencil size={15} /></button>
        : <button className="btn primary" onClick={() => setOpen(true)}><Plus size={16} />{button ?? "Tambah"}</button>}
      {open && (
        <Modal title={`${row ? "Ubah" : "Tambah"} ${title}`} onClose={() => setOpen(false)}>
          <Form fields={fields} initial={row ?? defaults} submit={async (v) => {
            await api(row ? `data/${resource}/${row.id}` : `data/${resource}`, row ? "PATCH" : "POST", prepare ? prepare(v) : v);
            setOpen(false);
            await run(async () => {}, "Berhasil disimpan");
          }} />
        </Modal>
      )}
    </>
  );
}

export function Delete({ resource, id, what }: { resource: string; id: string; what: string }) {
  const [open, setOpen] = useState(false);
  const run = useRun();
  return (
    <>
      <button className="btn ghost icon danger" onClick={() => setOpen(true)} aria-label={`Hapus ${what}`}><Trash2 size={15} /></button>
      {open && <Confirm text={`Hapus ${what}? Tindakan ini tidak bisa dibatalkan.`} onClose={() => setOpen(false)}
        onYes={() => run(() => api(`data/${resource}/${id}`, "DELETE"), "Berhasil dihapus")} />}
    </>
  );
}

export function Load({ q, empty, children }: { q: { data?: any; error?: string; loading: boolean; reload: () => void }; empty?: string; children: (data: any) => ReactNode }) {
  if (q.error) return <div className="state error" role="alert">{q.error}<button className="btn" onClick={() => q.reload()}>Coba lagi</button></div>;
  if (q.data === undefined) return <div className="stack" aria-label="Memuat" style={{ padding: "8px 0" }}><div className="skeleton" /><div className="skeleton" style={{ width: "70%" }} /><div className="skeleton" style={{ width: "85%" }} /></div>;
  if (empty && Array.isArray(q.data) && !q.data.length) return <div className="state">{empty}</div>;
  return <>{children(q.data)}</>;
}

export const Card = ({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) => (
  <section className="card">
    {(title || action) && <div className="card-head"><h2>{title}</h2>{action}</div>}
    {children}
  </section>
);

export const PageHead = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => (
  <div className="between"><div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div><div className="row">{children}</div></div>
);

export const Tabs = ({ value, set, items }: { value: string; set: (v: string) => void; items: string[] }) => (
  <div className="tabs" role="tablist">
    {items.map((i) => <button key={i} role="tab" aria-selected={value === i} className={value === i ? "on" : ""} onClick={() => set(i)}>{i}</button>)}
  </div>
);

export const Progress = ({ value, max, danger }: { value: number; max: number; danger?: boolean }) => (
  <div className="progress" role="progressbar" aria-valuenow={Math.round((value / max) * 100) || 0} aria-valuemin={0} aria-valuemax={100}>
    <i className={danger && value > max ? "over" : ""} style={{ width: `${Math.min(100, (value / max) * 100 || 0)}%` }} />
  </div>
);

export const Stat = ({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) => (
  <div className="card stat"><span className="muted small">{label}</span><b className={`num ${tone ?? ""}`}>{value}</b></div>
);

export function Bars({ data, format }: { data: { label: string; a: number; b?: number }[]; format: (n: number) => string }) {
  if (!data.length) return <div className="state">Belum ada data untuk ditampilkan.</div>;
  const max = Math.max(1, ...data.flatMap((d) => [d.a, d.b ?? 0]));
  return (
    <>
      <div className="bars" role="img" aria-label={data.map((d) => `${d.label}: ${format(d.a)}${d.b !== undefined ? ` dan ${format(d.b)}` : ""}`).join("; ")}>
        {data.map((d) => (
          <div key={d.label} title={`${d.label}\n${format(d.a)}${d.b !== undefined ? `\n${format(d.b)}` : ""}`}>
            <i style={{ height: `${(d.a / max) * 100}%` }} />
            {d.b !== undefined && <i className="neg" style={{ height: `${(d.b / max) * 100}%` }} />}
          </div>
        ))}
      </div>
      <div className="between small muted"><span>{data[0].label}</span><span>{data.at(-1)!.label}</span></div>
    </>
  );
}
