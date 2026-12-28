# Status pengujian & batasan

## Sudah diuji
- `npm test`: 12 uji (tanggal & pengulangan; dan ujung-ke-ujung pada PostgreSQL 16: autentikasi, saldo, isolasi antar pengguna, tagihan ganda, utang, AI dengan konfirmasi & izin, webhook WhatsApp, cron, cadangan/pulih, hapus data).
- Browser (Chromium) ukuran desktop 1360px dan ponsel 390px: semua halaman tanpa error konsol dan tanpa halaman melebar.

## Belum diuji dengan layanan asli
Gemini, WhatsApp Cloud API, dan Resend diuji dengan server tiruan atau belum sama sekali (Resend). Supabase dan Vercel belum dicoba; database diuji pada PostgreSQL biasa. Windows belum dicoba.

## Batasan
- Antarmuka hanya Bahasa Indonesia (belum ada pilihan bahasa lain).
- Login memakai sistem sendiri, bukan Supabase Auth.
- Ganti mata uang hanya mengubah format, tanpa konversi.
- Lampiran maks. 2 MB, disimpan di database, tidak masuk cadangan JSON.
- Jadwal berulang diubah/dihapus sebagai satu seri, belum per kejadian.
- Notifikasi browser hanya saat aplikasi terbuka.
- Pengingat WhatsApp yang gagal terkirim tidak diulang otomatis (tercatat di riwayat pesan).
- Riwayat chat disimpan di database tanpa enkripsi tingkat aplikasi.
- Teks data yang diizinkan dikirim ke Google Gemini saat Anda memakai fitur AI.

## Menjalankan uji (Linux/WSL)
`npm run build` lalu `TEST_DATABASE_URL=postgresql://... npm test`. **Database uji akan dikosongkan**, jangan pakai database asli.
