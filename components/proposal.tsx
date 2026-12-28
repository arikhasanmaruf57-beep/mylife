"use client";
import { useState } from "react";
import { api, changed, useApp } from "./client";

// Kartu konfirmasi: tidak ada data yang tersimpan sebelum tombol ditekan.
export function Proposal({ action }: { action: { id: string; summary: string } }) {
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const { toast } = useApp();
  const decide = async (approve: boolean) => {
    setBusy(true);
    try {
      const out = await api<{ message: string }>("confirm", "POST", { id: action.id, approve });
      setResult(out.message);
      changed();
    } catch (e) { toast((e as Error).message, true); }
    setBusy(false);
  };
  return (
    <div className="card stack" style={{ gap: 10 }}>
      {result ? <p>{result}</p> : (
        <>
          <p><span className="badge warn">Perlu konfirmasi</span> {action.summary}</p>
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={() => decide(true)}>Simpan</button>
            <button className="btn" disabled={busy} onClick={() => decide(false)}>Batal</button>
          </div>
        </>
      )}
    </div>
  );
}
