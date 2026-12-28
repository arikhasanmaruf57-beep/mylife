"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download } from "lucide-react";
import { api, useApp, useData, useFormat, useRun } from "@/components/client";
import { Card, Confirm, Form, Load, Modal, PageHead } from "@/components/ui";

const MODULES: [string, string][] = [["finance", "Keuangan"], ["calendar", "Jadwal"], ["tasks", "Tugas"], ["reminders", "Pengingat"], ["notes", "Catatan"], ["goals", "Target & kebiasaan"]];

export default function Settings() {
  const { user } = useApp();
  const router = useRouter();
  const run = useRun();
  const f = useFormat();
  const config = useData("config");
  const [restore, setRestore] = useState<unknown>(null);
  const [danger, setDanger] = useState<"data" | "account" | null>(null);
  const save = async (data: object) => {
    await api("settings", "POST", data);
    router.refresh();
    await run(async () => {}, "Pengaturan disimpan");
  };
  return (
    <>
      <PageHead title="Pengaturan" />
      <div className="grid">
        <Card title="Profil & akun">
          <p className="muted small" style={{ marginBottom: 12 }}>Email: {user.email}</p>
          <Form initial={user} submit={save} fields={[
            { name: "name", label: "Nama", required: true },
            { name: "timezone", label: "Zona waktu", type: "select", options: Intl.supportedValuesOf("timeZone").map((z) => [z, z]) },
            { name: "currency", label: "Mata uang (hanya format, tanpa konversi)", type: "select", options: ["IDR", "USD", "SGD", "MYR", "EUR"].map((c) => [c, c]) },
            { name: "theme", label: "Tampilan", type: "select", options: [["system", "Ikuti sistem"], ["light", "Light Mode"], ["dark", "Dark Mode"]] },
          ]} />
          <p className="muted small" style={{ marginTop: 10 }}>Bahasa: Indonesia.</p>
        </Card>
        <Card title="Konfigurasi AI">
          <Load q={config}>{(c) => <p className="small" style={{ marginBottom: 10 }}><span className={`badge ${c.ai.ready ? "accent" : "warn"}`}>{c.ai.ready ? "Gemini siap" : "API key belum diisi"}</span> Model: {c.ai.model}</p>}</Load>
          <p className="small muted">Data yang boleh diakses AI:</p>
          <Form initial={user.ai_access} fields={MODULES.map(([name, label]) => ({ name, label, type: "checkbox" as const, default: true }))} submit={(v) => save({ ai_access: v })} />
        </Card>
        <Card title="Notifikasi">
          <label className="check"><input type="checkbox" checked={user.notify.browser} onChange={async (e) => {
            const on = e.target.checked;
            if (on && (typeof Notification === "undefined" || (await Notification.requestPermission()) !== "granted"))
              return void run(async () => { throw new Error("Izin notifikasi ditolak browser."); });
            await run(() => save({ notify: { ...user.notify, browser: on } }));
          }} />Notifikasi browser saat aplikasi terbuka</label>
          <p style={{ marginTop: 10 }}><Link href="/whatsapp" className="btn">Konfigurasi WhatsApp →</Link></p>
        </Card>
        <Card title="Data & cadangan">
          <div className="stack">
            <a className="btn" href="/api/export?format=json"><Download size={15} />Unduh cadangan (JSON)</a>
            <p className="muted small">Lampiran file tidak termasuk dalam cadangan JSON.</p>
            <label className="field">Pulihkan dari cadangan
              <input className="input" type="file" accept="application/json" onChange={async (e) => {
                const file = e.target.files?.[0]; e.target.value = "";
                if (file) await run(async () => setRestore(JSON.parse(await file.text())));
              }} />
            </label>
            <button className="btn danger" onClick={() => setDanger("data")}>Hapus semua data</button>
            <button className="btn danger" onClick={() => setDanger("account")}>Hapus akun</button>
          </div>
        </Card>
        <Card title="Ubah password">
          <Form label="Ubah password" fields={[
            { name: "current", label: "Password saat ini", type: "password", required: true },
            { name: "password", label: "Password baru (min. 8)", type: "password", required: true },
          ]} submit={async (v) => { await api("auth/password", "POST", v); await run(async () => {}, "Password diubah. Sesi lain dikeluarkan."); }} />
        </Card>
        <Card title="Sesi aktif">
          <Load q={config}>{(c) => <div className="list">{c.sessions.map((s: any, i: number) => <div className="item small" key={i}><span className="grow">{s.user_agent || "Perangkat"}</span><span className="muted">{f.time(s.created_at)}</span></div>)}</div>}</Load>
        </Card>
      </div>
      {restore !== null && <Confirm label="Pulihkan" text="Data saat ini akan DIGANTI dengan isi cadangan. Lanjutkan?" onClose={() => setRestore(null)}
        onYes={() => run(() => api("import", "POST", restore), "Data dipulihkan")} />}
      {danger && (
        <Modal title={danger === "account" ? "Hapus akun" : "Hapus semua data"} onClose={() => setDanger(null)}>
          <p>Tindakan ini permanen. Unduh cadangan dulu bila perlu.</p>
          <Form label="Hapus permanen" fields={[{ name: "password", label: "Masukkan password", type: "password", required: true }]} submit={async (v) => {
            await api("wipe", "POST", { ...v, account: danger === "account" });
            if (danger === "account") location.href = "/register";
            else { setDanger(null); await run(async () => {}, "Semua data dihapus"); }
          }} />
        </Modal>
      )}
    </>
  );
}
