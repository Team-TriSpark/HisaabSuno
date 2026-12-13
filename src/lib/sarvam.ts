/**
 * Sarvam speech engine, server side. Request shapes come from docs/SARVAM_FACTS.md (official docs, re-read
 * 2026-12-12): STT is Saaras v4, TTS is Bulbul v4 Flash with Bulbul v3 as the fallback. Not verified with a real call.
 */

import { packForTag } from './lang/registry';

export const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
export const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';

export function sarvamKey(env: Record<string, string | undefined> = process.env): string {
  // the first of SARVAM_API_KEYS / SARVAM_API_KEY; paid calls go through voice/key-pool.ts, which rotates them
  return (`${env.SARVAM_API_KEYS ?? ''} ${env.SARVAM_API_KEY ?? ''}`.split(/[\s,;]+/).find((k) => k.trim()) ?? '').trim();
}

export class SarvamError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type FetchLike = typeof fetch;

/**
 * Turn a refused Sarvam response into a SarvamError. Errors come as `{ error: { message, code } }`. A used-up account
 * may answer 402, or 429/403 with a quota or credit code/message; those all become 402 so the key pool rests that key
 * for hours instead of retrying it every 30 seconds.
 */
export async function sarvamErrorFrom(res: Response, what: string): Promise<SarvamError> {
  let detail = '';
  try {
    const j = (await res.json()) as { error?: { message?: string; code?: string } };
    detail = `${j.error?.code ?? ''} ${j.error?.message ?? ''}`.trim();
  } catch {
    /* no JSON body */
  }
  const outOfCredit = res.status === 402 || ((res.status === 429 || res.status === 403) && /quota|credit|balance|insufficient/i.test(detail));
  return new SarvamError(outOfCredit ? 402 : res.status, `${what} ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`);
}

/** `keyterms` takes up to 50 strings of up to 64 characters and biases recognition (saaras:v4 only). */
export function cleanKeyterms(hints: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const h of hints ?? []) {
    const t = h.trim().slice(0, 64);
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
    if (out.length >= 50) break;
  }
  return out;
}

export function buildSttRequest(file: Blob, langTag: string, key: string, hints?: string[]): { url: string; init: RequestInit } {
  const form = new FormData();
  const wav = file.type.includes('wav');
  form.append('file', file, wav ? 'speech.wav' : 'speech.webm');
  form.append('model', 'saaras:v4');
  form.append('mode', 'transcribe');
  form.append('language_code', langTag);
  const terms = cleanKeyterms(hints);
  if (terms.length) form.append('keyterms', JSON.stringify(terms));
  return { url: SARVAM_STT_URL, init: { method: 'POST', headers: { 'api-subscription-key': key }, body: form } };
}

/** The model and speaker to try for a language. Bulbul v4 Flash first, Bulbul v3 as the safe second try. */
export interface TtsChoice {
  model: 'bulbul:v4-flash' | 'bulbul:v3';
  speaker: string;
}

/** v4-flash speaker names are `<name>_<lang>_<style>` and must match the language (docs list them per language). */
const V4_SPEAKER: Record<string, string> = {
  'mr-IN': 'ishita_mr_conversational',
  'bn-IN': 'roopa_bn_conversational',
  'kn-IN': 'chaitra_kn_conversation',
  'en-IN': 'simran_en_conversation',
};
const V3_SPEAKER = 'priya';
/** Bulbul v3 `roopa` (in the v3 speaker list, docs/SARVAM_FACTS.md); v3 speakers speak every v3 language. */
const HI_SPEAKER = 'roopa';
/** In the v4 Flash speaker list the API returned on 13 Dec (also roopa_hi_narration, _companion, _market, _recovery). */
const HI_V4_SPEAKER = 'roopa_hi_conversational';

/** `SARVAM_TTS_MODEL=bulbul:v3` skips v4 Flash. Anything else (or unset) means v4 Flash first. */
export function ttsPlan(langTag: string, env: Record<string, string | undefined> = process.env): TtsChoice[] {
  // Hindi speaks with Roopa (team choice, 13 Dec): v4 Flash roopa_hi_conversational, with v3 roopa as the fallback.
  // Both read a full read-back's amounts back exactly through Saaras (docs/SARVAM_FACTS.md, 13 Dec).
  // SARVAM_TTS_HI overrides it; a name with an underscore is a v4 Flash speaker, a plain name is v3.
  if (langTag === 'hi-IN') {
    const hi = (env.SARVAM_TTS_HI ?? '').trim() || HI_V4_SPEAKER;
    if ((env.SARVAM_TTS_MODEL ?? '').trim() === 'bulbul:v3') return [{ model: 'bulbul:v3', speaker: HI_SPEAKER }];
    return hi.includes('_') ? [{ model: 'bulbul:v4-flash', speaker: hi }, { model: 'bulbul:v3', speaker: HI_SPEAKER }] : [{ model: 'bulbul:v3', speaker: hi }];
  }
  const v3: TtsChoice = { model: 'bulbul:v3', speaker: V3_SPEAKER };
  // a language pack names its own v4 Flash speaker; with none (no suitable v4 voice) Bulbul v3 speaks
  const v4speaker = V4_SPEAKER[langTag] ?? packForTag(langTag)?.voice.v4Speaker;
  if ((env.SARVAM_TTS_MODEL ?? '').trim() === 'bulbul:v3' || !v4speaker) return [v3];
  return [{ model: 'bulbul:v4-flash', speaker: v4speaker }, v3];
}

export function buildTtsRequest(text: string, langTag: string, key: string, choice?: TtsChoice): { url: string; init: RequestInit } {
  const c = choice ?? ttsPlan(langTag, {})[0];
  return {
    url: SARVAM_TTS_URL,
    init: {
      method: 'POST',
      headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text.slice(0, 2500),
        language_code: langTag,
        model: c.model,
        speaker: c.speaker,
        output_audio_codec: 'mp3',
        // reads digits and dates as words in the right language
        enable_preprocessing: true,
      }),
    },
  };
}

export async function sarvamTranscribe(
  file: Blob,
  langTag: string,
  key: string,
  f: FetchLike = fetch,
  opts: { hints?: string[]; signal?: AbortSignal } = {},
): Promise<string> {
  const { url, init } = buildSttRequest(file, langTag, key, opts.hints);
  const res = await f(url, { ...init, signal: opts.signal });
  if (!res.ok) throw await sarvamErrorFrom(res, 'Sarvam STT');
  const j = (await res.json()) as { transcript?: string };
  return (j.transcript ?? '').trim();
}

/** Speak `text`; returns the base64 mp3 and the model that produced it. A refused speaker (400/422) falls to the next choice. */
export async function sarvamSpeakDetailed(
  text: string,
  langTag: string,
  key: string,
  f: FetchLike = fetch,
  opts: { signal?: AbortSignal; env?: Record<string, string | undefined> } = {},
): Promise<{ audio: string; model: string }> {
  const plan = ttsPlan(langTag, opts.env ?? process.env);
  let last: SarvamError | null = null;
  for (const choice of plan) {
    const { url, init } = buildTtsRequest(text, langTag, key, choice);
    const res = await f(url, { ...init, signal: opts.signal });
    if (!res.ok) {
      last = await sarvamErrorFrom(res, 'Sarvam TTS');
      // only a refused model/speaker is worth another try; rate limits, auth, credit and 5xx are not
      if (last.status === 400 || last.status === 404 || last.status === 422) continue;
      throw last;
    }
    const j = (await res.json()) as { audios?: string[] };
    const audio = j.audios?.[0];
    if (!audio) throw new SarvamError(502, 'Sarvam TTS returned no audio');
    return { audio, model: choice.model };
  }
  throw last ?? new SarvamError(502, 'Sarvam TTS failed');
}

export async function sarvamSpeak(text: string, langTag: string, key: string, f: FetchLike = fetch): Promise<string> {
  return (await sarvamSpeakDetailed(text, langTag, key, f)).audio; // base64 mp3
}
