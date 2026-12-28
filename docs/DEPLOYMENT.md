# Deployment

## Vercel
1. Unggah proyek ke repository GitHub **private**.
2. Di Vercel: **Add New → Project**, pilih repository.
3. Isi Environment Variables sesuai `.env.example`. `APP_URL` = alamat https Vercel Anda.
4. Deploy. Jalankan `npm run migrate` sekali dari komputer Anda dengan `DATABASE_URL` yang sama.
5. Segera buat akun pertama (pendaftaran pertama terbuka bagi siapa pun yang tahu alamatnya).

Catatan: paket Vercel Hobby hanya untuk pemakaian non-komersial. Project Supabase gratis di-pause setelah sekitar 1 minggu tidak aktif.

## Penjadwal pengingat (tiap menit)
Cron Vercel Hobby hanya sekali sehari, jadi pakai `pg_cron` di Supabase. Aktifkan ekstensi **pg_cron** dan **pg_net** (Database → Extensions), lalu di SQL Editor:

```sql
select cron.schedule('mylife-due', '* * * * *', $$
  select net.http_get(
    url := 'https://APLIKASI-ANDA.vercel.app/api/cron',
    headers := '{"Authorization": "Bearer ISI_CRON_SECRET"}'::jsonb,
    timeout_milliseconds := 30000);
$$);
```
Ini juga memberi aktivitas rutin ke database; jangan mengandalkannya sebagai jaminan anti-pause.

## WhatsApp Cloud API
1. https://developers.facebook.com → buat App jenis **Business**, tambahkan produk **WhatsApp**.
2. Salin **Phone Number ID** dan token. Token sementara berlaku singkat; untuk pemakaian tetap buat token System User.
3. **App settings → Basic → App Secret** → `WHATSAPP_APP_SECRET`.
4. Karang sendiri `WHATSAPP_VERIFY_TOKEN`, deploy, lalu di **WhatsApp → Configuration**:
   - Callback URL: `https://APLIKASI-ANDA/api/whatsapp/webhook`
   - Verify token: sama dengan di atas
   - Subscribe field **messages**
5. Di aplikasi: menu WhatsApp → isi nomor Anda (`628…`) → aktifkan notifikasi → **Kirim pesan tes**.
6. Untuk pengingat di luar jendela 24 jam, buat template (kategori Utility) dengan satu variabel `{{1}}`, mis. `Pengingat dari MyLife: {{1}} Silakan cek aplikasi.`, tunggu disetujui, isi `WHATSAPP_TEMPLATE_NAME`.
7. Periksa versi Graph API terbaru dan sesuaikan `WHATSAPP_API_VERSION` bila perlu.

**Kebijakan Meta:** sejak 15 Januari 2026 chatbot AI serbaguna dilarang di WhatsApp Business Platform. Asisten di sini diinstruksikan hanya mengelola data MyLife, tetapi penilaian akhir ada di Meta. Baca ketentuan terbaru sebelum mengaktifkan.
