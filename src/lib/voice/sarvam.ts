/**
 * Optional Sarvam engines, client side. They talk only to our own /api/stt and /api/tts (the key never
 * reaches the browser). NOT verified with a real call: see docs/SARVAM_FACTS.md.
 */
import { VoiceError, type ListenOptions, type SpeechInput, type SpeechOutput } from './types';

export class SarvamSpeechInput implements SpeechInput {
  readonly name = 'sarvam';
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private discard = false;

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

    const form = new FormData();
    form.append('file', new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), 'speech.webm');
    form.append('lang', opts.lang);
    let res: Response;
    try {
      res = await fetch('/api/stt', { method: 'POST', body: form });
    } catch {
      throw new VoiceError('network');
    }
    if (!res.ok) throw new VoiceError('service', `stt ${res.status}`);
    const j = (await res.json()) as { transcript?: string };
    const text = (j.transcript ?? '').trim();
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
        if (now - quietSince > 1300) onSilence();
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

export class SarvamSpeechOutput implements SpeechOutput {
  readonly name = 'sarvam';
  private audio: HTMLAudioElement | null = null;

  isSupported(): boolean {
    return typeof window !== 'undefined' && typeof Audio !== 'undefined';
  }

  async speak(text: string, langTag: string): Promise<void> {
    let res: Response;
    try {
      res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang: langTag }),
      });
    } catch {
      throw new VoiceError('network');
    }
    if (!res.ok) throw new VoiceError('service', `tts ${res.status}`);
    const j = (await res.json()) as { audio: string; mime?: string };
    const audio = new Audio(`data:${j.mime ?? 'audio/mpeg'};base64,${j.audio}`);
    this.audio = audio;
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new VoiceError('service', 'audio playback failed'));
      audio.play().catch(() => reject(new VoiceError('service', 'audio play blocked')));
    });
  }

  cancel(): void {
    this.audio?.pause();
    this.audio = null;
  }
}
