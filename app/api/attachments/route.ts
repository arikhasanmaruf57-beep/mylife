import { z } from "zod";
import { db } from "@/lib/server/db";
import { AppError, authed } from "@/lib/server/http";

const uuid = z.string().uuid();

export const GET = authed(async (req, user) => {
  const q = new URL(req.url).searchParams, sql = db();
  if (q.get("id")) {
    const [f] = await sql`select name, data from attachments where id = ${uuid.parse(q.get("id"))} and user_id = ${user.id}`;
    if (!f) throw new AppError("Lampiran tidak ditemukan.", 404);
    // Selalu diunduh (bukan ditampilkan) agar file HTML/SVG tidak bisa menjalankan skrip.
    return new Response(new Uint8Array(f.data), { headers: {
      "content-type": "application/octet-stream", "x-content-type-options": "nosniff",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    } });
  }
  return [...(await sql`select id, name, size from attachments where note_id = ${uuid.parse(q.get("note"))} and user_id = ${user.id} order by created_at`)];
});

export const POST = authed(async (req, user) => {
  if (Number(req.headers.get("content-length")) > 2_200_000) throw new AppError("Ukuran maksimal 2 MB.", 413);
  const form = await req.formData();
  const file = form.get("file"), note = uuid.parse(form.get("note"));
  if (!(file instanceof File) || !file.size) throw new AppError("Pilih file.");
  if (file.size > 2_097_152) throw new AppError("Ukuran maksimal 2 MB.", 413);
  await db()`insert into attachments (user_id, note_id, name, mime, size, data)
    values (${user.id}, ${note}, ${file.name.slice(0, 200)}, ${file.type}, ${file.size}, ${Buffer.from(await file.arrayBuffer())})`;
});

export const DELETE = authed(async (req, user) => {
  const id = uuid.parse(new URL(req.url).searchParams.get("id"));
  await db()`delete from attachments where id = ${id} and user_id = ${user.id}`;
});
