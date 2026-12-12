/**
 * Client side of the server engines (Wispr Flow, Sarvam). They talk only to our own /api/stt and /api/tts, so the keys
 * never reach the browser. Each call is timed out, and every attempt the server reports is written to the health record.
 */
import { encodeWav, WAV_RATE } from './wav';
import { beginSpeech, endSpeech } from './speech-bus';
import { recordVoiceCall } from './health';
import { VoiceError, type ListenOptions, type SpeechInput, type SpeechOutput } from './types';

export const STT_CLIENT_TIMEOUT_MS = 12000; // server tries two engines at 8 s each at worst; the second rarely runs long
export const TTS_CLIENT_TIMEOUT_MS = 7000;

/** fetch with a hard timeout that also works on old Android WebViews (no AbortSignal.timeout). */
export async function fetchWithTimeout(url: string, init: RequestInit, ms: number, f: typeof fetch = fetch): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await f(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

interface ServerAttempt {
  engine: string;
  ok: boolean;
  ms: number;
  status?: number;
  error?: string;
}

function recordAttempts(kind: 'stt' | 'tts', tried: ServerAttempt[] | undefined) {
  for (const a of tried ?? []) {
    recordVoiceCall({
      kind,
      engine: a.engine,
      ms: a.ms,
      ok: a.ok,
      error: a.ok ? undefined : `${a.error ?? 'failed'}${a.status ? ' ' + a.status : ''}`,
    });
  }
}

/**
 * Wispr only takes 16 kHz PCM16 WAV; a phone records WebM/Opus. Decode and resample in the browser; if the browser
 * cannot (no decodeAudioData for the codec), send the original and let the server skip Wispr.
 */
export async function toWav16k(blob: Blob): Promise<Blob> {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    let decoded: AudioBuffer;
    try {
      decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    } finally {
      void ctx.close();
    }
    const length = Math.max(1, Math.ceil(decoded.duration * WAV_RATE));
    const off = new OfflineAudioContext(1, length, WAV_RATE);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    const bytes = encodeWav(rendered.getChannelData(0), WAV_RATE);
    return new Blob([bytes as BlobPart], { type: 'audio/wav' });
  } catch {
    return blob;
  }
}

export class ServerSpeechInput implements SpeechInput {
  readonly name: string;
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private discard = false;

  /** `engines`: the server engines this stage may use, in order, e.g. ["wispr","sarvam"] */
  constructor(private engines: string[]) {
    this.name = engines[0] ?? 'sarvam';
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
  }

  async listen(opts: ListenOptions): Promise<string> {
    if (!this.isSupported()) throw new VoiceError('unsupported');
    this.discard = false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const name = (e as { name?: string }).name;
      throw new VoiceError(name === 'NotAllowedError' || name === 'SecurityError' ? 'not-allowed' : 'audio-capture');
    }
    if (this.discard) {
      // abort() ran while the permission prompt / device was opening: do not record, release the mic
      stream.getTracks().forEach((t) => t.stop());
      return '';
    }
    this.stream = stream;
    const chunks: Blob[] = [];
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    this.recorder = rec;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    const stopped = new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
    });
    const stopWatch = watchSilence(stream, () => rec.state !== 'inactive' && rec.stop());
    rec.start();
    const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), opts.maxMs ?? 10000);
    await stopped;
    clearTimeout(timer);
    stopWatch();
    stream.getTracks().forEach((t) => t.stop());
    this.recorder = null;
    this.stream = null;
    if (this.discard || chunks.length === 0) return '';
    opts.onRecorded?.();

    const raw = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
    const clip = await toWav16k(raw);
    const form = new FormData();
    form.append('file', clip, clip.type.includes('wav') ? 'speech.wav' : 'speech.webm');
    form.append('lang', opts.lang);
    form.append('engines', JSON.stringify(this.engines));
    if (opts.hints?.length) form.append('hints', JSON.stringify(opts.hints.slice(0, 50)));

    let res: Response;
    try {
      res = await fetchWithTimeout('/api/stt', { method: 'POST', body: form }, STT_CLIENT_TIMEOUT_MS);
    } catch (e) {
      const timeout = (e as { name?: string }).name === 'AbortError';
      recordVoiceCall({ kind: 'stt', engine: this.name, ms: STT_CLIENT_TIMEOUT_MS, ok: false, error: timeout ? 'timeout' : 'network' });
      throw new VoiceError('network');
    }
    const body = (await res.json().catch(() => ({}))) as { transcript?: string; tried?: ServerAttempt[] };
    recordAttempts('stt', body.tried);
    if (!res.ok) throw new VoiceError('service', `stt ${res.status}`);
    const text = (body.transcript ?? '').trim();
    opts.onInterim?.(text);
    return text;
  }

  stop(): void {
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
  }

  abort(): void {
    this.discard = true;
    this.stop();
  }
}

/** Calls onSilence after speech was heard and then about 1.3 s of quiet. Returns a disposer. */
function watchSilence(stream: MediaStream, onSilence: () => void): () => void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    let heardSpeech = false;
    let quietSince = 0;
    const iv = setInterval(() => {
      analyser.getByteTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      const now = Date.now();
      if (peak > 12) {
        heardSpeech = true;
        quietSince = 0;
      } else if (heardSpeech) {
        quietSince ||= now;
        if (now - quietSince > 1700) onSilence(); // 1.7 s: a bookkeeper pauses between a name and an amount
      }
    }, 120);
    return () => {
      clearInterval(iv);
      void ctx.close();
    };
  } catch {
    return () => {};
  }
}

export class ServerSpeechOutput implements SpeechOutput {
  readonly name = 'sarvam';
  private audio: HTMLAudioElement | null = null;
  /** bumped by cancel(): a reply that arrives after a cancel is not played */
  private token = 0;

  isSupported(): boolean {
    return typeof window !== 'undefined' && typeof Audio !== 'undefined';
  }

  async speak(text: string, langTag: string): Promise<void> {
    this.cancel();
    const mine = ++this.token;
    const busId = beginSpeech(() => this.cancel());
    try {
      await this.fetchAndPlay(text, langTag, mine);
    } finally {
      endSpeech(busId);
    }
  }

  private async fetchAndPlay(text: string, langTag: string, mine: number): Promise<void> {
    const t0 = Date.now();
    let res: Response;
    try {
      res = await fetchWithTimeout(
        '/api/tts',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: langTag }) },
        TTS_CLIENT_TIMEOUT_MS,
      );
    } catch (e) {
      const timeout = (e as { name?: string }).name === 'AbortError';
      recordVoiceCall({ kind: 'tts', engine: 'sarvam', ms: Date.now() - t0, ok: false, error: timeout ? 'timeout' : 'network' });
      throw new VoiceError('network');
    }
    if (!res.ok) {
      recordVoiceCall({ kind: 'tts', engine: 'sarvam', ms: Date.now() - t0, ok: false, error: `http ${res.status}` });
      throw new VoiceError('service', `tts ${res.status}`);
    }
    const j = (await res.json()) as { audio: string; mime?: string };
    recordVoiceCall({ kind: 'tts', engine: 'sarvam', ms: Date.now() - t0, ok: true });
    if (mine !== this.token) return; // cancelled while the audio was downloading: stay quiet
    const audio = new Audio(`data:${j.mime ?? 'audio/mpeg'};base64,${j.audio}`);
    this.audio = audio;
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onpause = () => resolve(); // cancel() pauses: the speak() call ends instead of hanging
      audio.onerror = () => reject(new VoiceError('service', 'audio playback failed'));
      audio.play().catch(() => reject(new VoiceError('service', 'audio play blocked')));
    });
  }

  cancel(): void {
    this.token++;
    this.audio?.pause();
    this.audio = null;
  }
}
