import type { Field } from "./ui";

export const REPEAT: [string, string][] = [["none", "Tidak berulang"], ["daily", "Setiap hari"], ["weekly", "Setiap minggu"], ["monthly", "Setiap bulan"], ["yearly", "Setiap tahun"]];
export const repeatLabel = (v: string) => (v === "none" ? "" : REPEAT.find((r) => r[0] === v)?.[1] ?? "");
export const PRIORITY: [string, string][] = [["medium", "Sedang"], ["high", "Tinggi"], ["low", "Rendah"]];
export const STATUS: [string, string][] = [["todo", "Belum"], ["doing", "Dikerjakan"], ["done", "Selesai"]];
export const opts = (rows: any[] | undefined, none?: string): [string, string][] =>
  [...(none ? ([["", none]] as [string, string][]) : []), ...(rows ?? []).map((r) => [r.id, r.name] as [string, string])];

export const txFields = (wallets: any[], cats: any[]): Field[] => {
  const byType = (type: string): Field => ({
    name: "category_id", label: "Kategori", type: "select", show: (v) => v.type === type,
    options: opts(cats.filter((c) => c.type === type), "Tanpa kategori"),
  });
  return [
    { name: "type", label: "Jenis", type: "select", options: [["expense", "Pengeluaran"], ["income", "Pemasukan"], ["transfer", "Transfer antar dompet"]] },
    { name: "amount", label: "Jumlah", type: "number", required: true },
    { name: "wallet_id", label: "Dompet", type: "select", options: opts(wallets) },
    { name: "to_wallet_id", label: "Ke dompet", type: "select", options: opts(wallets, "Pilih tujuan"), show: (v) => v.type === "transfer" },
    byType("expense"), byType("income"),
    { name: "date", label: "Tanggal", type: "date", required: true },
    { name: "note", label: "Catatan" },
  ];
};

export const eventFields: Field[] = [
  { name: "title", label: "Judul", required: true },
  { name: "starts_at", label: "Mulai", type: "datetime-local", required: true },
  { name: "ends_at", label: "Selesai (opsional)", type: "datetime-local" },
  { name: "repeat", label: "Pengulangan", type: "select", options: REPEAT },
  { name: "repeat_until", label: "Berulang sampai (opsional)", type: "date", show: (v) => v.repeat !== "none" },
  { name: "remind_minutes", label: "Ingatkan sebelumnya", type: "select",
    options: [["", "Tidak"], ["0", "Saat mulai"], ["10", "10 menit"], ["30", "30 menit"], ["60", "1 jam"], ["1440", "1 hari"]] },
  { name: "category", label: "Kategori" },
  { name: "location", label: "Lokasi" },
  { name: "note", label: "Catatan", type: "textarea" },
];
export const reminderFields: Field[] = [
  { name: "title", label: "Ingatkan tentang", required: true },
  { name: "remind_at", label: "Tanggal dan jam", type: "datetime-local", required: true },
  { name: "repeat", label: "Pengulangan", type: "select", options: REPEAT },
  { name: "category", label: "Kategori" },
];
export const taskFields: Field[] = [
  { name: "title", label: "Judul", required: true },
  { name: "description", label: "Deskripsi", type: "textarea" },
  { name: "status", label: "Status", type: "select", options: STATUS },
  { name: "priority", label: "Prioritas", type: "select", options: PRIORITY },
  { name: "due_date", label: "Tenggat", type: "date" },
  { name: "category", label: "Kategori" },
  { name: "subtasks_text", label: "Subtugas (satu per baris)", type: "textarea" },
];
export const taskPrepare = (old?: any) => ({ subtasks_text, ...v }: Record<string, any>) => ({
  ...v,
  subtasks: String(subtasks_text ?? "").split("\n").map((s) => s.trim()).filter(Boolean)
    .map((title) => ({ title, done: old?.subtasks?.find((s: any) => s.title === title)?.done ?? false })),
});
export const noteFields: Field[] = [
  { name: "title", label: "Judul", required: true },
  { name: "content", label: "Isi", type: "textarea" },
  { name: "folder", label: "Folder" },
  { name: "category", label: "Kategori" },
  { name: "tags_text", label: "Tag (pisahkan dengan koma)" },
  { name: "pinned", label: "Sematkan di atas", type: "checkbox" },
];
export const notePrepare = ({ tags_text, ...v }: Record<string, any>) => ({
  ...v, tags: String(tags_text ?? "").split(",").map((s) => s.trim()).filter(Boolean),
});
