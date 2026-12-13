/**
 * Browser engines: Web Speech API recognition (webkitSpeechRecognition) and speechSynthesis.
 * Free, no keys. Chrome and Edge only for recognition; speechSynthesis is wider.
 */
import { VoiceError, type ListenOptions, type SpeechInput, type SpeechOutput } from './types';
import { beginSpeech, endSpeech } from './speech-bus';
import { browserSpeechTag } from '../lang/registry';

/* Minimal typings: lib.dom does not ship SpeechRecognition everywhere. */
interface SRAlternative {
  transcript: string;
}
interface SRResult {
  isFinal: boolean;
  0: SRAlternative;
  length: number;
}
interface SREvent {
  resultIndex: number;
  results: { length: number; [i: number]: SRResult };
}
interface SRErrorEvent {
  error: string;
}
interface SRInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRCtor = new () => SRInstance;

function getSR(): SRCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export class BrowserSpeechInput implements SpeechInput {
  readonly name = 'browser';
  private rec: SRInstance | null = null;
  private aborted = false;

  isSupported(): boolean {
    return getSR() !== null;
  }

  listen(opts: ListenOptions): Promise<string> {
    const SR = getSR();
    if (!SR) return Promise.reject(new VoiceError('unsupported'));
    this.abort();
    this.aborted = false;
    return new Promise<string>((resolve, reject) => {
      const rec = new SR();
      this.rec = rec;
      rec.lang = browserSpeechTag(opts.lang); // 'hi-IN'
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      let finalText = '';
      let interim = '';
      let error: string | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;

      rec.onresult = (e) => {
        interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript + ' ';
          else interim += r[0].transcript;
        }
        opts.onInterim?.((finalText + interim).trim());
      };
      rec.onerror = (e) => {
        error = e.error;
      };
      rec.onend = () => {
        if (timer) clearTimeout(timer);
        if (this.rec === rec) this.rec = null;
        const text = (finalText || interim).trim();
        if (this.aborted) return resolve('');
        if (error === 'not-allowed' || error === 'service-not-allowed') return reject(new VoiceError('not-allowed'));
        if (error === 'audio-capture') return reject(new VoiceError('audio-capture'));
        if (error === 'network') return reject(new VoiceError('network'));
        // 'no-speech' and 'aborted' are normal: she said nothing
        resolve(text);
      };
      try {
        rec.start();
      } catch {
        reject(new VoiceError('unknown'));
        return;
      }
      if (opts.maxMs) timer = setTimeout(() => rec.stop(), opts.maxMs);
    });
  }

  stop(): void {
    this.rec?.stop();
  }

  abort(): void {
    this.aborted = true;
    try {
      this.rec?.abort();
    } catch {
      /* already stopped */
    }
    this.rec = null;
  }
}

/**
 * How natural a device voice sounds, best first. Edge's "Online (Natural)" and other neural voices are close to human;
 * Chrome's "Google ..." voices are network voices, far better than the old local SAPI voices ("Microsoft Hemant") that
 * made read-backs sound robotic. All of these are free: they come with the browser or the phone.
 */
export function voiceScore(v: Pick<SpeechSynthesisVoice, 'name' | 'localService'>): number {
  const n = v.name.toLowerCase();
  if (/natural|neural|wavenet|premium|enhanced/.test(n)) return 3;
  if (n.includes('google')) return 2;
  if (v.localService === false) return 1; // some other network voice
  return 0;
}

const best = (list: SpeechSynthesisVoice[]) =>
  list.reduce<SpeechSynthesisVoice | null>((b, v) => (!b || voiceScore(v) > voiceScore(b) ? v : b), null);

/**
 * Pick a voice for a BCP-47 tag: the most natural voice with the exact tag (hi-IN), then of the same language, then a
 * Hindi voice for Marathi (same script), else none (browser default).
 */
export function pickVoice(voices: SpeechSynthesisVoice[], tag: string): SpeechSynthesisVoice | null {
  const norm = (s: string) => s.replace('_', '-').toLowerCase();
  const want = norm(browserSpeechTag(tag)); // the browser's own tag where it differs from Sarvam's (Odia: or-IN)
  const lang = want.split('-')[0];
  const exact = best(voices.filter((v) => norm(v.lang) === want));
  if (exact) return exact;
  const same = best(voices.filter((v) => norm(v.lang).split('-')[0] === lang));
  if (same) return same;
  if (lang === 'mr') {
    // Marathi is written in Devanagari: a Hindi voice reads it far better than an English one
    return best(voices.filter((v) => norm(v.lang).startsWith('hi')));
  }
  return null;
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 700);
  });
}

/** Split long text at sentence ends: Chrome drops utterances longer than about 15 seconds. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[।.?!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export class BrowserSpeechOutput implements SpeechOutput {
  readonly name = 'browser';
  private token = 0;

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  /**
   * A voice for this language exists on the device. Hindi and English are assumed (Chrome picks a voice from the
   * utterance's lang itself); Marathi, Bengali and Kannada need a real voice, otherwise the next engine speaks.
   */
  async canSpeak(langTag: string): Promise<boolean> {
    if (!this.isSupported()) return false;
    const base = langTag.split(/[-_]/)[0].toLowerCase();
    if (base === 'hi' || base === 'en') return true;
    return pickVoice(await loadVoices(), langTag) !== null;
  }

  async speak(text: string, langTag: string): Promise<void> {
    if (!this.isSupported()) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const mine = ++this.token;
    const busId = beginSpeech(() => this.cancel());
    try {
      await this.speakSentences(text, langTag, mine);
    } finally {
      endSpeech(busId);
    }
  }

  private async speakSentences(text: string, langTag: string, mine: number): Promise<void> {
    const synth = window.speechSynthesis;
    const voices = await loadVoices();
    const voice = pickVoice(voices, langTag);
    for (const sentence of splitSentences(text)) {
      if (mine !== this.token) return; // cancelled or replaced
      await new Promise<void>((resolve) => {
        const u = new SpeechSynthesisUtterance(sentence);
        u.lang = browserSpeechTag(langTag);
        if (voice) u.voice = voice;
        u.rate = 0.92;
        // some engines never fire onend: do not let the meeting hang
        // Chrome sometimes never fires onend (no voice for the language, or a lost utterance).
        // Poll the engine: once it has gone quiet, move on. The long guard is the last resort.
        let finished = false;
        let started = false;
        const startedAt = Date.now();
        const done = () => {
          if (finished) return;
          finished = true;
          clearTimeout(guard);
          clearInterval(poll);
          resolve();
        };
        const guard = setTimeout(done, Math.max(4000, sentence.length * 180));
        const poll = setInterval(() => {
          if (synth.speaking) started = true;
          const quiet = !synth.speaking && !synth.pending;
          if (quiet && (started || Date.now() - startedAt > 2500)) done();
        }, 300);
        u.onstart = () => {
          started = true;
        };
        u.onend = done;
        u.onerror = done;
        synth.speak(u);
      });
    }
  }

  cancel(): void {
    this.token++;
    if (this.isSupported()) window.speechSynthesis.cancel();
  }
}
