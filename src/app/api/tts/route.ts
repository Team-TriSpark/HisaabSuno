import { SarvamError, sarvamSpeakDetailed, ttsPlan } from "@/lib/sarvam";
import { markSarvamOutOfCredit, reserve } from "@/lib/voice/budget";
import { anyKeySet, withSarvamKey } from "@/lib/voice/key-pool";
import { cachedSpeech, rememberSpeech, attachVoicePersistence } from "@/lib/voice/persist";

export const dynamic = "force-dynamic";

const TTS_TIMEOUT_MS = 6000;

/** Longer text is not sent to Sarvam (the phone's voice reads it): a read-back is about 150 characters. */
const MAX_PAID_CHARS = 400;

/**
 * Same text, same language, same voice: same audio. A memory cache in front of the database cache (voice/persist.ts),
 * so prompts like "अगली सदस्य" and repeated read-backs are paid for once, even across restarts.
 */
const CACHE_MAX = 300;
const g = globalThis as unknown as { __hisaabTts?: Map<string, { audio: string; model: string }> };
const cache = (g.__hisaabTts ??= new Map());

/**
 * Text-to-speech through Sarvam Bulbul (v4 Flash, then v3), the first read-back voice (TTS_ORDER); the browser voice is
 * the client fallback. Repeats come from the memory and database caches. Keys rotate (voice/key-pool.ts). 503 {error:'key not set'} with no key; 413 past MAX_PAID_CHARS; 429 {error:'daily voice budget used'}
 * past SARVAM_TTS_CHARS_PER_DAY (the client then shows the text). 6 s timeout.
 */
export async function POST(req: Request) {
  if (!anyKeySet()) return Response.json({ error: "key not set" }, { status: 503 });
  attachVoicePersistence();
  let refund: (() => void) | null = null;
  try {
    const body = (await req.json()) as { text?: string; lang?: string };
    if (!body.text) return Response.json({ error: "text missing" }, { status: 400 });
    // Sarvam wants a full tag (hi-IN); a bare "hi" gets a 400, so fill in the region
    const raw = (body.lang ?? "hi-IN").trim();
    const lang = /^[a-z]{2}$/i.test(raw) ? `${raw.toLowerCase()}-IN` : raw;
    if (body.text.length > MAX_PAID_CHARS) return Response.json({ error: "text too long for the paid voice" }, { status: 413 });
    const voice = ttsPlan(lang, process.env)[0];
    const key = `${lang}|${voice.model}|${voice.speaker}|${body.text}`;
    const hit = cache.get(key) ?? cachedSpeech(key);
    if (hit) {
      cache.delete(key); // move to the newest end (or in from the database cache)
      cache.set(key, hit);
      return Response.json({ audio: hit.audio, mime: "audio/mpeg", engine: "sarvam", model: hit.model, ms: 0, cached: true });
    }
    refund = reserve("tts", Math.min(body.text.length, 2500));
    if (!refund) return Response.json({ error: "daily voice budget used" }, { status: 429 });
    const t0 = Date.now();
    const { audio, model } = await withSarvamKey((apiKey) =>
      sarvamSpeakDetailed(body.text!, lang, apiKey, fetch, { signal: AbortSignal.timeout(TTS_TIMEOUT_MS) }),
    );
    cache.set(key, { audio, model });
    setTimeout(() => rememberSpeech(key, audio, model), 0); // after the answer is on its way
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
    return Response.json({ audio, mime: "audio/mpeg", engine: "sarvam", model, ms: Date.now() - t0 });
  } catch (e) {
    refund?.();
    const status = e instanceof SarvamError ? e.status : 502;
    if (status === 402) markSarvamOutOfCredit(); // no credit: stop asking for a while, the phone's voice takes over
    return Response.json({ error: "sarvam unavailable" }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
