"use client";
import { useEffect, useRef, useState } from "react";
import { Send, Trash2 } from "lucide-react";
import { api, useData, useRun } from "@/components/client";
import { Confirm, Load, PageHead } from "@/components/ui";
import { Proposal } from "@/components/proposal";

const EXAMPLES = ["Catat pengeluaran 25 ribu untuk makan", "Besok jam 8 pagi ingatkan saya mengerjakan tugas", "Berapa total pengeluaran saya bulan ini?", "Jadwalkan belajar kalkulus setiap Senin jam 7 malam"];

export default function Assistant() {
  const q = useData("chat");
  const run = useRun();
  const [text, setText] = useState("");
  const [sending, setSending] = useState("");
  const [clear, setClear] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [q.data, sending]);
  const send = async (message: string) => {
    if (!message.trim() || sending) return;
    setSending(message); setText("");
    const ok = await run(() => api("chat", "POST", { message }));
    if (!ok) setText(message);
    setSending("");
  };
  return (
    <>
      <PageHead title="Asisten AI" sub="Setiap perubahan data menunggu konfirmasi Anda.">
        <button className="btn" onClick={() => setClear(true)}><Trash2 size={15} />Hapus riwayat</button>
      </PageHead>
      <Load q={q}>{(d) => (
        <div className="stack">
          {!d.ready && <div className="notice">Gemini belum dikonfigurasi. Isi <code>GEMINI_API_KEY</code> di server, lalu mulai ulang aplikasi.</div>}
          {!d.messages.length && !sending && <div className="state">Coba salah satu perintah ini:<div className="row" style={{ justifyContent: "center" }}>{EXAMPLES.map((e) => <button key={e} className="btn" style={{ whiteSpace: "normal" }} disabled={!d.ready} onClick={() => send(e)}>{e}</button>)}</div></div>}
          {d.messages.map((m: any) => <div key={m.id} className={`bubble ${m.role === "user" ? "user" : ""}`}>{m.content}</div>)}
          {sending && <><div className="bubble user">{sending}</div><div className="bubble muted">Sedang memproses…</div></>}
          {d.pending.map((a: any) => <Proposal key={a.id} action={a} />)}
          <div ref={end} />
          <form className="row" style={{ flexWrap: "nowrap" }} onSubmit={(e) => { e.preventDefault(); send(text.trim()); }}>
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Tulis perintah atau pertanyaan" aria-label="Pesan" maxLength={2000} />
            <button className="btn primary icon" disabled={!d.ready || !!sending || !text.trim()} aria-label="Kirim"><Send size={16} /></button>
          </form>
        </div>
      )}</Load>
      {clear && <Confirm text="Hapus seluruh riwayat percakapan (web dan WhatsApp) beserta usulan AI?" onClose={() => setClear(false)} onYes={() => run(() => api("clearchat", "POST", {}), "Riwayat dihapus")} />}
    </>
  );
}
