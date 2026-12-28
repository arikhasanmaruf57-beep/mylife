"use client";
import { api, useApp } from "@/components/client";
import { Card, Form, PageHead } from "@/components/ui";

export default function Setup() {
  const { user } = useApp();
  return (
    <>
      <PageHead title="Lengkapi profil" sub="Bisa diubah kapan saja di Pengaturan." />
      <div style={{ maxWidth: 480 }}>
        <Card>
          <Form initial={user} label="Mulai gunakan MyLife" fields={[
            { name: "name", label: "Nama panggilan", required: true },
            { name: "timezone", label: "Zona waktu", type: "select", options: [["Asia/Jakarta", "WIB (Jakarta)"], ["Asia/Makassar", "WITA (Makassar)"], ["Asia/Jayapura", "WIT (Jayapura)"]] },
            { name: "currency", label: "Mata uang", type: "select", options: [["IDR", "Rupiah (IDR)"], ["USD", "USD"], ["SGD", "SGD"], ["MYR", "MYR"], ["EUR", "EUR"]] },
          ]} submit={async (v) => { await api("settings", "POST", { ...v, profile_done: true }); location.href = "/"; }} />
        </Card>
      </div>
    </>
  );
}
