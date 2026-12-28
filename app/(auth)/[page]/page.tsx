"use client";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Form, type Field } from "@/components/ui";
import { api } from "@/components/client";

const email: Field = { name: "email", label: "Email", type: "email", required: true };
const password: Field = { name: "password", label: "Password (min. 8 karakter)", type: "password", required: true };
const PAGES: Record<string, { title: string; label: string; action: string; fields: Field[] }> = {
  login: { title: "Masuk", label: "Masuk", action: "login", fields: [email, { ...password, label: "Password" }] },
  register: { title: "Buat akun", label: "Daftar", action: "register", fields: [{ name: "name", label: "Nama", required: true }, email, password] },
  forgot: { title: "Lupa password", label: "Kirim tautan reset", action: "forgot", fields: [email] },
  reset: { title: "Password baru", label: "Ubah password", action: "reset", fields: [password] },
};

export default function AuthPage() {
  const { page } = useParams<{ page: string }>();
  const [message, setMessage] = useState("");
  const cfg = PAGES[page];
  if (!cfg) notFound();
  return (
    <div className="auth">
      <div className="card stack">
        <div className="brand" style={{ padding: 0 }}><Sparkles size={18} color="var(--accent)" />MyLife AI</div>
        <h1>{cfg.title}</h1>
        {message ? <p role="status">{message}</p> : (
          <Form key={page} fields={cfg.fields} label={cfg.label} submit={async (v) => {
            const token = new URLSearchParams(location.search).get("token") ?? "";
            const out = await api(`auth/${cfg.action}`, "POST", page === "reset" ? { ...v, token } : v);
            if (page === "login") location.href = "/";
            else if (page === "register") location.href = "/setup";
            else setMessage(page === "reset" ? "Password berhasil diubah. Silakan masuk." : out.message);
          }} />
        )}
        <div className="between small muted">
          {page === "login" ? <><Link href="/register">Buat akun</Link><Link href="/forgot">Lupa password?</Link></> : <Link href="/login">Kembali ke halaman masuk</Link>}
        </div>
      </div>
    </div>
  );
}
