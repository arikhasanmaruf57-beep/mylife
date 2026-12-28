"use client";
import { useRouter } from "next/navigation";
import { api, useApp, useData, useFormat, useRun } from "@/components/client";
import { Card, Form, Load, PageHead } from "@/components/ui";

export default function WhatsApp() {
  const { user } = useApp();
  const f = useFormat();
  const run = useRun();
  const router = useRouter();
  const q = useData("config");
  const flag = (ok: boolean) => <span className={`badge ${ok ? "accent" : "warn"}`}>{ok ? "Terisi" : "Belum"}</span>;
  return (
    <>
      <PageHead title="WhatsApp" sub="WhatsApp Cloud API resmi dari Meta" />
      <Load q={q}>{({ whatsapp: w, messages }) => (
        <>
          <div className="grid">
            <Card title="Status koneksi" action={<span className={`badge ${w.ready && w.appSecret && w.verifyToken ? "accent" : "warn"}`}>{w.ready && w.appSecret && w.verifyToken ? "Siap" : "Belum lengkap"}</span>}>
              <div className="list">
                <div className="item"><span className="grow">Access token & Phone Number ID</span>{flag(w.ready)}</div>
                <div className="item"><span className="grow">App Secret (validasi signature)</span>{flag(w.appSecret)}</div>
                <div className="item"><span className="grow">Verify token webhook</span>{flag(w.verifyToken)}</div>
                <div className="item"><span className="grow">Secret penjadwal (cron)</span>{flag(w.cron)}</div>
                <div className="item"><span className="grow">Template di luar jendela 24 jam</span><span className="muted small">{w.template || "Belum diatur"}</span></div>
                <div className="item"><span className="grow">URL webhook<br /><code className="small">{w.webhookUrl}</code></span></div>
              </div>
              <p className="muted small">Secret hanya diisi di environment server, tidak pernah lewat browser.</p>
            </Card>
            <Card title="Nomor & notifikasi">
              <Form initial={{ whatsapp_number: user.whatsapp_number ?? "", whatsapp: user.notify.whatsapp }} fields={[
                { name: "whatsapp_number", label: "Nomor WhatsApp Anda (628…)" },
                { name: "whatsapp", label: "Kirim pengingat dan jadwal lewat WhatsApp", type: "checkbox" },
              ]} submit={async (v) => {
                await api("settings", "POST", { whatsapp_number: v.whatsapp_number, notify: { ...user.notify, whatsapp: v.whatsapp } });
                router.refresh(); await run(async () => {}, "Disimpan");
              }} />
              <button className="btn" style={{ marginTop: 10 }} onClick={() => run(() => api("watest", "POST", {}), "Pesan tes diterima WhatsApp")}>Kirim pesan tes</button>
              <p className="muted small" style={{ marginTop: 10 }}>Hanya nomor ini yang diproses. Di WhatsApp, perubahan data disimpan setelah Anda membalas YA. Meta melarang chatbot AI serbaguna di API ini, jadi asisten dibatasi ke pengelolaan data MyLife.</p>
            </Card>
          </div>
          <Card title="Riwayat pesan">
            {!messages.length ? <div className="state">Belum ada pesan.</div> : <div className="list">{messages.map((m: any) => (
              <div className="item" key={m.id}><span className="badge">{m.direction === "in" ? "Masuk" : "Keluar"}</span>
                <span className="grow">{m.body}{m.error && <><br /><span className="neg small">{m.error}</span></>}</span>
                <span className="muted small" style={{ textAlign: "right" }}>{m.status}<br />{f.time(m.created_at)}</span></div>
            ))}</div>}
          </Card>
        </>
      )}</Load>
    </>
  );
}
