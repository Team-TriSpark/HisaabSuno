import { SarvamError, sarvamKey, sarvamTranscribe } from "@/lib/sarvam";

export const dynamic = "force-dynamic";

/** Speech-to-text through Sarvam. 503 {error:'key not set'} when SARVAM_API_KEY is empty. */
export async function POST(req: Request) {
  const key = sarvamKey();
  if (!key) return Response.json({ error: "key not set" }, { status: 503 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) return Response.json({ error: "file missing" }, { status: 400 });
    const lang = String(form.get("lang") ?? "hi-IN");
    const transcript = await sarvamTranscribe(file, lang, key);
    return Response.json({ transcript });
  } catch (e) {
    const status = e instanceof SarvamError ? e.status : 502;
    return Response.json({ error: "sarvam unavailable" }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
