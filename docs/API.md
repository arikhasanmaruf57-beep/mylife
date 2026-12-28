# Arsitektur & API

```
app/(app)      halaman          lib/server/resources  CRUD + validasi
app/(auth)     login dsb.       lib/server/actions    bayar tagihan, cicilan, snooze
app/api        endpoint         lib/server/overview   dashboard & laporan
components     UI reusable      lib/server/ai         alat AI + konfirmasi
db/schema.sql  database         lib/server/whatsapp   webhook & pengiriman
```
Browser tidak pernah mengakses database langsung. Semua query dibatasi `user_id`; foreign key gabungan mencegah data menunjuk milik pengguna lain. RLS aktif tanpa policy untuk menutup Data API Supabase. Saldo tidak disimpan, selalu dihitung dari transaksi.

Autentikasi: cookie `mylife_session` (HttpOnly), password scrypt. Respons galat: `{ "error": "..." }`.

| Method | Path | Fungsi |
|---|---|---|
| POST | /api/auth/{register,login,logout,forgot,reset,password} | akun & sesi |
| GET/POST | /api/data/{wallets,categories,transactions,budgets,recurring,debts,goals,habits,events,reminders,tasks,notes} | daftar / tambah (`q`, `from`, `to`, `type`, `category_id`) |
| PATCH/DELETE | /api/data/{resource}/{id} | ubah / hapus |
| GET | /api/data/reminder_log | riwayat pengingat |
| POST | /api/do/recurring/{id}/{pay,skip} · debts/{id}/pay · habits/{id}/toggle · goals/{id}/progress · reminders/{id}/{done,snooze} | aksi |
| GET | /api/{me,dashboard,reports,agenda,search,export,notifications,chat,config} | baca |
| POST | /api/{chat,confirm,briefing,clearchat,settings,watest,import,wipe} | AI, pengaturan, data |
| GET/POST/DELETE | /api/attachments | lampiran catatan |
| GET/POST | /api/whatsapp/webhook | verifikasi & pesan Meta |
| GET | /api/cron | kirim pengingat (`Authorization: Bearer CRON_SECRET`) |
