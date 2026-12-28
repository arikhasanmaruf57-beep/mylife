"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { api, useData, useFormat, useRun } from "@/components/client";
import { Card, Delete, Editor, Form, Load, Modal, PageHead, Progress, Stat, Tabs, type Field } from "@/components/ui";
import { opts, txFields } from "@/components/fields";
import { addDays, nthDate } from "@/lib/time";

const TABS = ["Transaksi", "Dompet", "Anggaran", "Rutin", "Utang & Piutang", "Kategori"];

export default function Finance() {
  const [tab, setTab] = useState(TABS[0]);
  const wallets = useData<any[]>("data/wallets");
  const cats = useData<any[]>("data/categories");
  const f = useFormat();
  const w = wallets.data ?? [], c = cats.data ?? [];
  const month = f.today.slice(0, 7);
  const lastDay = addDays(nthDate(`${month}-01`, "monthly", 1), -1);
  const report = useData(`reports?from=${month}-01&to=${lastDay}`);
  return (
    <>
      <PageHead title="Keuangan" sub={f.date(f.today, { month: "long", year: "numeric" })}>
        {w.length > 0 && <Editor resource="transactions" title="transaksi" button="Transaksi" fields={txFields(w, c)} defaults={{ date: f.today }} />}
      </PageHead>
      <div className="stats">
        <Stat label="Total saldo" value={wallets.data ? f.money(w.reduce((s, x) => s + x.balance, 0)) : "…"} />
        <Stat label="Pemasukan bulan ini" value={report.data ? f.money(report.data.finance.income) : "…"} tone="pos" />
        <Stat label="Pengeluaran bulan ini" value={report.data ? f.money(report.data.finance.expense) : "…"} tone="neg" />
      </div>
      <Tabs value={tab} set={setTab} items={TABS} />
      {tab === "Transaksi" && <Transactions wallets={w} cats={c} />}
      {tab === "Dompet" && (
        <Card title="Dompet" action={<Editor resource="wallets" title="dompet" fields={walletFields} />}>
          <Load q={wallets} empty="Belum ada dompet.">{(rows) => <div className="list">{rows.map((r: any) => (
            <div className="item" key={r.id}><span className="grow">{r.name} <span className="badge">{walletKinds.find((k) => k[0] === r.kind)?.[1]}</span></span><b className="num">{f.money(r.balance)}</b>
              <Editor resource="wallets" title="dompet" fields={walletFields} row={r} /><Delete resource="wallets" id={r.id} what={`dompet ${r.name}`} /></div>
          ))}</div>}</Load>
        </Card>
      )}
      {tab === "Anggaran" && <Budgets cats={c} report={report} />}
      {tab === "Rutin" && <Recurring wallets={w} cats={c} />}
      {tab === "Utang & Piutang" && <Debts wallets={w} />}
      {tab === "Kategori" && <Categories cats={cats} />}
    </>
  );
}

const walletKinds: [string, string][] = [["cash", "Tunai"], ["bank", "Bank"], ["ewallet", "E-wallet"], ["savings", "Tabungan"]];
const walletFields: Field[] = [
  { name: "name", label: "Nama dompet", required: true },
  { name: "kind", label: "Jenis", type: "select", options: walletKinds },
  { name: "opening_balance", label: "Saldo awal", type: "number", default: 0 },
];

function Transactions({ wallets, cats }: { wallets: any[]; cats: any[] }) {
  const f = useFormat();
  const [filter, setFilter] = useState(() => ({ from: "", to: "", category_id: "", type: "", q: typeof window === "undefined" ? "" : new URLSearchParams(location.search).get("q") ?? "" }));
  const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();
  const rows = useData<any[]>(`data/transactions?${query}`);
  const name = (list: any[], id: string) => list.find((x) => x.id === id)?.name;
  const input = (key: keyof typeof filter, type: string, label: string) => (
    <input className="input" style={{ width: 160 }} type={type} aria-label={label} placeholder={label} title={label}
      value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })} />
  );
  return (
    <Card title="Riwayat transaksi" action={<a className="btn" href={`/api/export?${query}`}><Download size={15} />CSV</a>}>
      <div className="row" style={{ marginBottom: 8 }}>
        {input("from", "date", "Dari tanggal")}{input("to", "date", "Sampai tanggal")}
        <select className="input" style={{ width: 160 }} aria-label="Jenis" value={filter.type} onChange={(e) => setFilter({ ...filter, type: e.target.value })}>
          <option value="">Semua jenis</option><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option><option value="transfer">Transfer</option>
        </select>
        <select className="input" style={{ width: 180 }} aria-label="Kategori" value={filter.category_id} onChange={(e) => setFilter({ ...filter, category_id: e.target.value })}>
          <option value="">Semua kategori</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.type === "income" ? "masuk" : "keluar"})</option>)}
        </select>
        {input("q", "search", "Cari catatan")}
      </div>
      <Load q={rows} empty="Belum ada transaksi.">{(data) => <div className="list">{data.map((t: any) => (
        <div className="item" key={t.id}>
          <span className="grow">{t.note || name(cats, t.category_id) || (t.type === "transfer" ? "Transfer" : "Transaksi")}
            <br /><span className="muted small">{f.date(t.date)} · {name(wallets, t.wallet_id)}{t.to_wallet_id && ` → ${name(wallets, t.to_wallet_id)}`}{t.category_id && ` · ${name(cats, t.category_id)}`}{t.debt_id && " · utang/piutang"}</span></span>
          <b className={`num ${t.type === "income" ? "pos" : t.type === "expense" ? "neg" : ""}`}>{t.type === "income" ? "+" : t.type === "expense" ? "−" : ""}{f.money(t.amount)}</b>
          {!t.debt_id && <Editor resource="transactions" title="transaksi" fields={txFields(wallets, cats)} row={t} />}
          <Delete resource="transactions" id={t.id} what="transaksi ini" />
        </div>
      ))}</div>}</Load>
    </Card>
  );
}

function Budgets({ cats, report }: { cats: any[]; report: any }) {
  const f = useFormat();
  const rows = useData<any[]>("data/budgets");
  const fields: Field[] = [
    { name: "category_id", label: "Kategori pengeluaran", type: "select", options: opts(cats.filter((c) => c.type === "expense")) },
    { name: "amount", label: "Batas per bulan", type: "number", required: true },
  ];
  return (
    <Card title="Anggaran bulanan" action={<Editor resource="budgets" title="anggaran" fields={fields} />}>
      <Load q={rows} empty="Belum ada anggaran. Tambahkan batas per kategori.">{(data) => <div className="list">{data.map((b: any) => {
        const spent = report.data?.finance.budgets.find((x: any) => x.id === b.id)?.spent ?? 0;
        const name = cats.find((c) => c.id === b.category_id)?.name ?? "";
        return (
          <div className="item" key={b.id}>
            <div className="grow stack" style={{ gap: 6 }}><div className="between"><span>{name}</span><span className={`num small ${spent > b.amount ? "neg" : "muted"}`}>{f.money(spent)} / {f.money(b.amount)}</span></div><Progress value={spent} max={b.amount} danger /></div>
            <Editor resource="budgets" title="anggaran" fields={fields} row={b} /><Delete resource="budgets" id={b.id} what={`anggaran ${name}`} />
          </div>
        );
      })}</div>}</Load>
    </Card>
  );
}

function Recurring({ wallets, cats }: { wallets: any[]; cats: any[] }) {
  const f = useFormat();
  const run = useRun();
  const rows = useData<any[]>("data/recurring");
  const cat = (type: string): Field => ({ name: "category_id", label: "Kategori", type: "select", show: (v) => v.type === type, options: opts(cats.filter((c) => c.type === type), "Tanpa kategori") });
  const fields: Field[] = [
    { name: "name", label: "Nama (mis. Listrik, Kos)", required: true },
    { name: "type", label: "Jenis", type: "select", options: [["expense", "Pengeluaran"], ["income", "Pemasukan"]] },
    { name: "amount", label: "Jumlah", type: "number", required: true },
    { name: "wallet_id", label: "Dompet", type: "select", options: opts(wallets) },
    cat("expense"), cat("income"),
    { name: "repeat", label: "Pengulangan", type: "select", options: [["monthly", "Bulanan"], ["weekly", "Mingguan"], ["daily", "Harian"], ["yearly", "Tahunan"]] },
    { name: "next_date", label: "Jatuh tempo berikutnya", type: "date", required: true, default: f.today },
  ];
  const doIt = (r: any, action: string, msg: string) => run(() => api(`do/recurring/${r.id}/${action}`, "POST", { due: r.next_date }), msg);
  return (
    <Card title="Tagihan & transaksi berulang" action={<Editor resource="recurring" title="transaksi rutin" fields={fields} />}>
      <Load q={rows} empty="Belum ada tagihan rutin.">{(data) => <div className="list">{data.map((r: any) => (
        <div className="item" key={r.id} style={{ flexWrap: "wrap" }}>
          <span className="grow">{r.name} {r.next_date <= f.today && <span className="badge danger">Jatuh tempo</span>}<br /><span className="muted small">Berikutnya {f.date(r.next_date)}</span></span>
          <b className="num">{f.money(r.amount)}</b>
          <button className="btn" onClick={() => doIt(r, "pay", "Dicatat ke transaksi")}>{r.type === "expense" ? "Bayar" : "Terima"}</button>
          <button className="btn ghost" onClick={() => doIt(r, "skip", "Periode dilewati")}>Lewati</button>
          <Editor resource="recurring" title="transaksi rutin" fields={fields} row={r} /><Delete resource="recurring" id={r.id} what={r.name} />
        </div>
      ))}</div>}</Load>
    </Card>
  );
}

function Debts({ wallets }: { wallets: any[] }) {
  const f = useFormat();
  const run = useRun();
  const rows = useData<any[]>("data/debts");
  const [pay, setPay] = useState<any>(null);
  const base: Field[] = [
    { name: "kind", label: "Jenis", type: "select", options: [["utang", "Utang (saya meminjam)"], ["piutang", "Piutang (saya meminjamkan)"]] },
    { name: "person", label: "Nama orang / lembaga", required: true },
    { name: "amount", label: "Jumlah", type: "number", required: true },
    { name: "due_date", label: "Jatuh tempo", type: "date" },
    { name: "note", label: "Catatan" },
  ];
  const create: Field[] = [...base, { name: "wallet_id", label: "Catat uangnya di dompet", type: "select", options: opts(wallets, "Tidak mengubah saldo") }];
  return (
    <Card title="Utang & piutang" action={<Editor resource="debts" title="utang/piutang" fields={create} />}>
      <Load q={rows} empty="Tidak ada catatan utang atau piutang.">{(data) => <div className="list">{data.map((d: any) => (
        <div className="item" key={d.id} style={{ flexWrap: "wrap" }}>
          <div className="grow stack" style={{ gap: 6 }}>
            <span><span className={`badge ${d.kind === "utang" ? "warn" : "accent"}`}>{d.kind}</span> {d.person} {d.due_date && <span className="muted small">· tempo {f.date(d.due_date)}</span>}</span>
            <Progress value={d.paid} max={d.amount} />
            <span className="small muted">Sisa {f.money(d.amount - d.paid)} dari {f.money(d.amount)}</span>
          </div>
          {d.paid < d.amount ? <button className="btn" onClick={() => setPay(d)}>Cicil / lunasi</button> : <span className="badge accent">Lunas</span>}
          <Editor resource="debts" title="utang/piutang" fields={base} row={d} /><Delete resource="debts" id={d.id} what={`${d.kind} ${d.person} beserta transaksinya`} />
        </div>
      ))}</div>}</Load>
      {pay && (
        <Modal title={`Pembayaran ${pay.kind}: ${pay.person}`} onClose={() => setPay(null)}>
          <Form fields={[
            { name: "amount", label: "Jumlah", type: "number", required: true, default: pay.amount - pay.paid },
            { name: "wallet_id", label: "Dompet", type: "select", options: opts(wallets, "Tidak mengubah saldo") },
          ]} submit={async (v) => { await api(`do/debts/${pay.id}/pay`, "POST", v); setPay(null); await run(async () => {}, "Pembayaran dicatat"); }} />
        </Modal>
      )}
    </Card>
  );
}

function Categories({ cats }: { cats: any }) {
  const fields: Field[] = [{ name: "name", label: "Nama", required: true }, { name: "type", label: "Jenis", type: "select", options: [["expense", "Pengeluaran"], ["income", "Pemasukan"]] }];
  return (
    <Card title="Kategori transaksi" action={<Editor resource="categories" title="kategori" fields={fields} />}>
      <Load q={cats} empty="Belum ada kategori.">{(data) => <div className="list">{data.map((c: any) => (
        <div className="item" key={c.id}><span className="grow">{c.name} <span className="badge">{c.type === "income" ? "Pemasukan" : "Pengeluaran"}</span></span>
          <Editor resource="categories" title="kategori" fields={[fields[0]]} row={c} /><Delete resource="categories" id={c.id} what={`kategori ${c.name}`} /></div>
      ))}</div>}</Load>
    </Card>
  );
}
