/**
 * Optional Sarvam speech engine, server side. Request shapes come from docs/SARVAM_FACTS.md
 * (official docs, read 2026-11-28). Not verified with a real call: no key was available.
 */

export const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
export const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';

export function sarvamKey(): string {
  return (process.env.SARVAM_API_KEY ?? '').trim();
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

export function buildSttRequest(file: Blob, langTag: string, key: string): { url: string; init: RequestInit } {
  const form = new FormData();
  form.append('file', file, 'speech.webm');
  form.append('model', 'saaras:v4');
  form.append('mode', 'transcribe');
  form.append('language_code', langTag);
  return { url: SARVAM_STT_URL, init: { method: 'POST', headers: { 'api-subscription-key': key }, body: form } };
}

export function buildTtsRequest(text: string, langTag: string, key: string): { url: string; init: RequestInit } {
  return {
    url: SARVAM_TTS_URL,
    init: {
      method: 'POST',
      headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text.slice(0, 2500),
        language_code: langTag,
        model: 'bulbul:v3',
        speaker: 'priya',
        output_audio_codec: 'mp3',
      }),
    },
  };
}

export async function sarvamTranscribe(file: Blob, langTag: string, key: string, f: FetchLike = fetch): Promise<string> {
  const { url, init } = buildSttRequest(file, langTag, key);
  const res = await f(url, init);
  if (!res.ok) throw new SarvamError(res.status, `Sarvam STT ${res.status}`);
  const j = (await res.json()) as { transcript?: string };
  return (j.transcript ?? '').trim();
}

export async function sarvamSpeak(text: string, langTag: string, key: string, f: FetchLike = fetch): Promise<string> {
  const { url, init } = buildTtsRequest(text, langTag, key);
  const res = await f(url, init);
  if (!res.ok) throw new SarvamError(res.status, `Sarvam TTS ${res.status}`);
  const j = (await res.json()) as { audios?: string[] };
  const audio = j.audios?.[0];
  if (!audio) throw new SarvamError(502, 'Sarvam TTS returned no audio');
  return audio; // base64 mp3
}
