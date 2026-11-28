import { SarvamError, sarvamKey, sarvamSpeak } from "@/lib/sarvam";

export const dynamic = "force-dynamic";

/** Text-to-speech through Sarvam. 503 {error:'key not set'} when SARVAM_API_KEY is empty. */
export async function POST(req: Request) {
  const key = sarvamKey();
  if (!key) return Response.json({ error: "key not set" }, { status: 503 });
  try {
    const body = (await req.json()) as { text?: string; lang?: string };
    if (!body.text) return Response.json({ error: "text missing" }, { status: 400 });
    const audio = await sarvamSpeak(body.text, body.lang ?? "hi-IN", key);
    return Response.json({ audio, mime: "audio/mpeg" });
  } catch (e) {
    const status = e instanceof SarvamError ? e.status : 502;
    return Response.json({ error: "sarvam unavailable" }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
