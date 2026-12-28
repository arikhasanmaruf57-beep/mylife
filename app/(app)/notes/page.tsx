"use client";
import { useState } from "react";
import { Paperclip, Pin, Trash2 } from "lucide-react";
import { api, useData, useFormat, useRun } from "@/components/client";
import { Card, Confirm, Delete, Editor, Load, Modal, PageHead } from "@/components/ui";
import { noteFields, notePrepare } from "@/components/fields";

export default function Notes() {
  const f = useFormat();
  const run = useRun();
  const [q, setQ] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(location.search).get("q") ?? ""));
  const [folder, setFolder] = useState("");
  const [files, setFiles] = useState<any>(null);
  const rows = useData<any[]>(`data/notes${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  const folders = [...new Set((rows.data ?? []).map((n) => n.folder).filter(Boolean))];
  return (
    <>
      <PageHead title="Catatan"><Editor resource="notes" title="catatan" button="Catatan" fields={noteFields} prepare={notePrepare} /></PageHead>
      <div className="row">
        <input className="input" style={{ maxWidth: 300 }} type="search" placeholder="Cari judul, isi, atau tag" aria-label="Cari catatan" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ width: 180 }} aria-label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)}><option value="">Semua folder</option>{folders.map((x) => <option key={x}>{x}</option>)}</select>
      </div>
      <Load q={rows}>{(data) => {
        const list = data.filter((n: any) => !folder || n.folder === folder);
        if (!list.length) return <div className="state">Belum ada catatan.</div>;
        return <div className="grid">{list.map((n: any) => (
          <Card key={n.id} title={n.title} action={<button className="btn ghost icon" aria-label={n.pinned ? "Lepas sematan" : "Sematkan"} aria-pressed={n.pinned}
            onClick={() => run(() => api(`data/notes/${n.id}`, "PATCH", { pinned: !n.pinned }))}><Pin size={15} fill={n.pinned ? "currentColor" : "none"} /></button>}>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 180, overflow: "auto" }}>{n.content}</p>
            <div className="row small muted" style={{ margin: "10px 0 6px" }}>
              {n.folder && <span className="badge accent">{n.folder}</span>}{n.category && <span className="badge">{n.category}</span>}
              {n.tags.map((t: string) => <span key={t}>#{t}</span>)}<span>{f.time(n.updated_at)}</span>
            </div>
            <div className="row">
              <button className="btn ghost" onClick={() => setFiles(n)}><Paperclip size={15} />Lampiran</button>
              <Editor resource="notes" title="catatan" fields={noteFields} prepare={notePrepare} row={{ ...n, tags_text: n.tags.join(", ") }} />
              <Delete resource="notes" id={n.id} what={n.title} />
            </div>
          </Card>
        ))}</div>;
      }}</Load>
      {files && <Attachments note={files} onClose={() => setFiles(null)} />}
    </>
  );
}

function Attachments({ note, onClose }: { note: any; onClose: () => void }) {
  const run = useRun();
  const list = useData<any[]>(`attachments?note=${note.id}`);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  return (
    <Modal title={`Lampiran: ${note.title}`} onClose={onClose}>
      <Load q={list} empty="Belum ada lampiran.">{(data) => <div className="list">{data.map((a: any) => (
        <div className="item" key={a.id}><a className="grow" href={`/api/attachments?id=${a.id}`}><u>{a.name}</u></a><span className="muted small">{Math.ceil(a.size / 1024)} KB</span>
          <button className="btn ghost icon danger" aria-label={`Hapus ${a.name}`} onClick={() => setDel(a)}><Trash2 size={15} /></button></div>
      ))}</div>}</Load>
      <label className="field">Unggah file (maks. 2 MB)
        <input className="input" type="file" disabled={busy} onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const form = new FormData(); form.set("note", note.id); form.set("file", file);
          setBusy(true); await run(() => api("attachments", "POST", form), "Lampiran diunggah"); setBusy(false);
          e.target.value = "";
        }} />
      </label>
      {del && <Confirm text={`Hapus lampiran ${del.name}?`} onClose={() => setDel(null)} onYes={() => run(() => api(`attachments?id=${del.id}`, "DELETE"), "Lampiran dihapus")} />}
    </Modal>
  );
}
