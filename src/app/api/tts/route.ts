import { SarvamError, sarvamKey, sarvamSpeakDetailed } from "@/lib/sarvam";

export const dynamic = "force-dynamic";

const TTS_TIMEOUT_MS = 6000;

/**
 * Text-to-speech through Sarvam Bulbul (v4 Flash, then v3). The browser's own voice is tried first on the client; this
 * is the second stage. 503 {error:'key not set'} when SARVAM_API_KEY is empty. 6 s timeout.
 */
export async function POST(req: Request) {
  const key = sarvamKey();
  if (!key) return Response.json({ error: "key not set" }, { status: 503 });
  try {
    const body = (await req.json()) as { text?: string; lang?: string };
    if (!body.text) return Response.json({ error: "text missing" }, { status: 400 });
    const t0 = Date.now();
    const { audio, model } = await sarvamSpeakDetailed(body.text, body.lang ?? "hi-IN", key, fetch, {
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });
    return Response.json({ audio, mime: "audio/mpeg", engine: "sarvam", model, ms: Date.now() - t0 });
  } catch (e) {
    const status = e instanceof SarvamError ? e.status : 502;
    return Response.json({ error: "sarvam unavailable" }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
