import { SarvamError, sarvamKey, sarvamSpeakDetailed } from "@/lib/sarvam";
import { markSarvamOutOfCredit, reserve } from "@/lib/voice/budget";

export const dynamic = "force-dynamic";

const TTS_TIMEOUT_MS = 6000;

/**
 * Same text, same language: same audio. Prompts like "अगली सदस्य" and repeated read-backs come from memory, which is
 * instant and does not use the daily budget. Bounded, oldest entry dropped first.
 */
const CACHE_MAX = 300;
const g = globalThis as unknown as { __hisaabTts?: Map<string, { audio: string; model: string }> };
const cache = (g.__hisaabTts ??= new Map());

/**
 * Text-to-speech through Sarvam Bulbul (v4 Flash, then v3), the first read-back voice (TTS_ORDER); the browser voice is
 * the client fallback. Repeats come from a memory cache. 503 {error:'key not set'} when SARVAM_API_KEY is empty; 429 {error:'daily voice budget used'}
 * past SARVAM_TTS_CHARS_PER_DAY (the client then shows the text). 6 s timeout.
 */
export async function POST(req: Request) {
  const apiKey = sarvamKey();
  if (!apiKey) return Response.json({ error: "key not set" }, { status: 503 });
  let refund: (() => void) | null = null;
  try {
    const body = (await req.json()) as { text?: string; lang?: string };
    if (!body.text) return Response.json({ error: "text missing" }, { status: 400 });
    // Sarvam wants a full tag (hi-IN); a bare "hi" gets a 400, so fill in the region
    const raw = (body.lang ?? "hi-IN").trim();
    const lang = /^[a-z]{2}$/i.test(raw) ? `${raw.toLowerCase()}-IN` : raw;
    const key = `${lang}|${body.text}`;
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key); // move to the newest end
      cache.set(key, hit);
      return Response.json({ audio: hit.audio, mime: "audio/mpeg", engine: "sarvam", model: hit.model, ms: 0, cached: true });
    }
    refund = reserve("tts", Math.min(body.text.length, 2500));
    if (!refund) return Response.json({ error: "daily voice budget used" }, { status: 429 });
    const t0 = Date.now();
    const { audio, model } = await sarvamSpeakDetailed(body.text, lang, apiKey, fetch, {
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });
    cache.set(key, { audio, model });
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
    return Response.json({ audio, mime: "audio/mpeg", engine: "sarvam", model, ms: Date.now() - t0 });
  } catch (e) {
    refund?.();
    const status = e instanceof SarvamError ? e.status : 502;
    if (status === 402) markSarvamOutOfCredit(); // no credit: stop asking for a while, the phone's voice takes over
    return Response.json({ error: "sarvam unavailable" }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
