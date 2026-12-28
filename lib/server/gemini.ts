import { AppError } from "./http";

export type Part = { text?: string; thought?: boolean; functionCall?: { id?: string; name: string; args?: Record<string, unknown> }; functionResponse?: unknown };
export type Content = { role: "user" | "model"; parts: Part[] };

export const geminiReady = () => Boolean(process.env.GEMINI_API_KEY);
export const geminiModel = () => process.env.GEMINI_MODEL || "gemini-3.8-flash";

export async function generate(system: string, contents: Content[], tools?: object[]): Promise<Content> {
  if (!geminiReady()) throw new AppError("AI belum dikonfigurasi. Isi GEMINI_API_KEY di server.", 503);
  const base = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
  let res: Response;
  try {
    res = await fetch(`${base}/v1beta/models/${geminiModel()}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] }, contents,
        ...(tools?.length ? { tools: [{ functionDeclarations: tools }] } : {}),
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new AppError("Gemini tidak dapat dihubungi. Coba lagi.", 502);
  }
  if (!res.ok) {
    console.error("Gemini", res.status, (await res.text()).slice(0, 500));
    throw new AppError(res.status === 429 ? "Kuota Gemini habis. Coba lagi nanti." : "Permintaan ke Gemini gagal. Periksa API key dan nama model.", 502);
  }
  const data = await res.json();
  const content = data.candidates?.[0]?.content;
  if (!content?.parts) throw new AppError("Gemini tidak memberikan jawaban.", 502);
  return content as Content; // dikirim balik apa adanya (termasuk thoughtSignature)
}

export const textOf = (c: Content) => c.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("").trim();
