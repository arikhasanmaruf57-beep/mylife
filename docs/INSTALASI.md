# Instalasi di Windows 11 (untuk pemula)

## 1. Pasang alat
1. Node.js versi LTS (22 atau lebih baru): https://nodejs.org
2. Visual Studio Code: https://code.visualstudio.com
3. Ekstrak ZIP, buka folder `mylife-ai` di VS Code, lalu menu **Terminal → New Terminal**.

## 2. Buat database (Supabase)
1. Daftar di https://supabase.com dan buat project baru. Catat **database password**.
2. Klik **Connect**, pilih **Transaction pooler**, salin connection string (port 6543).

## 3. Konfigurasi
```powershell
copy .env.example .env.local
```
Buka `.env.local` lalu isi:
- `DATABASE_URL`: string dari langkah 2 (ganti `[YOUR-PASSWORD]`), tambahkan `?sslmode=require` di ujung.
- `APP_URL=http://localhost:3000`
- `GEMINI_API_KEY`: dari https://aistudio.google.com/apikey

File `.env.local` berisi rahasia. Jangan diunggah ke GitHub (sudah ada di `.gitignore`).

## 4. Jalankan
```powershell
npm install
npm run migrate
npm run dev
```
Buka http://localhost:3000, klik **Buat akun**. Akun pertama selalu diizinkan; setelah itu pendaftaran tertutup kecuali `ALLOW_REGISTRATION=true`.

## Pengingat saat di komputer sendiri
WhatsApp/pengingat terjadwal butuh pemanggil berkala. Isi `CRON_SECRET` (teks acak panjang), lalu di terminal kedua: `npm run cron`.

## Masalah umum
| Gejala | Penyebab / solusi |
|---|---|
| `DATABASE_URL belum diisi` | File harus bernama `.env.local` di folder utama |
| Gagal konek database | Password salah, atau project Supabase sedang pause (buka dashboard, Resume) |
| "AI belum dikonfigurasi" | Isi `GEMINI_API_KEY`, lalu hentikan (Ctrl+C) dan jalankan lagi |
| Lupa password | `npm run reset-password -- email@anda.com PasswordBaru123` |
