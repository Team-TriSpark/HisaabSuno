/**
 * Wispr Flow speech-to-text, server side. Request shape from docs/WISPR_FACTS.md (official docs, read 2026-12-12):
 * POST https://platform-api.wisprflow.ai/api/v1/dash/api, `Authorization: Bearer <key>`, JSON body with base64 16 kHz
 * PCM16 WAV in `audio`, `language` as ISO 639-1 codes, and `context.dictionary_context` for names and terms.
 *
 * The key stays on the server. NOT verified with a real call (no key was available when this was written).
 */
import { normalizeWav16k, toBase64 } from './wav';

export const WISPR_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/api';
export const WISPR_WARMUP_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/warmup_dash';
/** API limit: 25 MB or about 6 minutes of audio. */
export const WISPR_MAX_BYTES = 25 * 1024 * 1024;

export function wisprKey(env: Record<string, string | undefined> = process.env): string {
  return (env.WISPR_API_KEY ?? '').trim();
}

export class WisprError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type FetchLike = typeof fetch;

/** "hi-IN" -> "hi". Wispr takes ISO 639-1 codes. */
export function wisprLanguage(langTag: string): string {
  const base = langTag.split(/[-_]/)[0].toLowerCase();
  return /^[a-z]{2,3}$/.test(base) ? base : 'hi';
}

/** The request for one clip. `wav` must already be 16 kHz mono PCM16 (use normalizeWav16k). */
export function buildWisprRequest(wav: Uint8Array, langTag: string, key: string, hints: string[] = []): { url: string; init: RequestInit } {
  return {
    url: WISPR_URL,
    init: {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio: toBase64(wav),
        language: [wisprLanguage(langTag)],
        context: {
          app: { type: 'other' },
          dictionary_context: hints.slice(0, 100),
        },
      }),
    },
  };
}

/**
 * Transcribe a clip. The clip must be a PCM16 WAV (any rate; it is converted to 16 kHz mono here). Anything else
 * (WebM from MediaRecorder) throws WisprError(415): Wispr cannot read it, and the chain moves on to Sarvam.
 */
export async function wisprTranscribe(
  file: Blob,
  langTag: string,
  key: string,
  opts: { hints?: string[]; fetchImpl?: FetchLike; signal?: AbortSignal } = {},
): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const wav = normalizeWav16k(bytes);
  if (!wav) throw new WisprError(415, 'Wispr needs a PCM16 WAV clip');
  if (wav.length > WISPR_MAX_BYTES) throw new WisprError(413, 'clip too long for Wispr');
  const { url, init } = buildWisprRequest(wav, langTag, key, opts.hints);
  const res = await (opts.fetchImpl ?? fetch)(url, { ...init, signal: opts.signal });
  if (!res.ok) throw new WisprError(res.status, `Wispr STT ${res.status}`);
  const j = (await res.json()) as { text?: string };
  return (j.text ?? '').trim();
}

/**
 * Ask Wispr to keep a connection warm so the first real call is faster ("Warm Up API"). Best effort: errors and a slow
 * answer are ignored. Called when the app reports its voice setup, which happens as the meeting screen opens.
 */
export async function wisprWarmup(key: string, f: FetchLike = fetch, timeoutMs = 3000): Promise<boolean> {
  try {
    const res = await f(WISPR_WARMUP_URL, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}
