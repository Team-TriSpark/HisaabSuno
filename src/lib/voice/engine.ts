/**
 * Builds the voice engine from what /api/voice says is available.
 *
 *   listening (STT_ORDER): Wispr Flow -> Sarvam Saaras (both through our server) -> browser Web Speech -> typed box
 *   speaking:              browser voice when the device has one for the language -> Sarvam Bulbul -> text on screen
 *
 * Every stage can fail (error, timeout, key missing) and the chain moves on by itself; a stage that failed is left alone
 * for a minute, then tried again, so a recovered engine is picked up without a reload. A meeting is never blocked, and
 * every call is written to the health record (health.ts) for the voice chip.
 */
import { BrowserSpeechInput, BrowserSpeechOutput } from './browser';
import { recordVoiceCall } from './health';
import type { VoiceInfo } from './order';
import { ServerSpeechInput, ServerSpeechOutput } from './server';
import { VoiceError, type ListenOptions, type SpeechInput, type SpeechOutput, type VoiceEngine } from './types';

/** Errors that mean "this engine is unavailable", as opposed to "she did not speak" or "mic denied". */
function engineFailure(e: unknown): boolean {
  return e instanceof VoiceError && (e.code === 'service' || e.code === 'network' || e.code === 'unsupported');
}

export const RETRY_AFTER_MS = 60_000;

export interface ChainOptions {
  /** how long a failed stage is skipped before it is tried again */
  cooldownMs?: number;
  now?: () => number;
  /** called when a stage failed and the next one takes over */
  onFallback?: (from: string, to: string | null) => void;
}

/** Try listening stages in order; an engine failure moves to the next stage. Not-allowed / no-mic errors are rethrown. */
export class ChainInput implements SpeechInput {
  readonly name: string;
  private failedAt = new Map<SpeechInput, number>();
  private active: SpeechInput;
  private cooldown: number;
  private now: () => number;

  constructor(
    private stages: SpeechInput[],
    private opts: ChainOptions = {},
  ) {
    this.name = stages[0]?.name ?? 'browser';
    this.active = stages[0];
    this.cooldown = opts.cooldownMs ?? RETRY_AFTER_MS;
    this.now = opts.now ?? Date.now;
  }

  isSupported(): boolean {
    return this.stages.some((s) => s.isSupported());
  }

  private usable(s: SpeechInput): boolean {
    if (!s.isSupported()) return false;
    const at = this.failedAt.get(s);
    return at === undefined || this.now() - at >= this.cooldown;
  }

  async listen(opts: ListenOptions): Promise<string> {
    const live = this.stages.filter((s) => this.usable(s));
    // every stage cooling down: try them all again rather than give up
    const order = live.length ? live : this.stages.filter((s) => s.isSupported());
    if (!order.length) throw new VoiceError('unsupported');
    let lastError: unknown = null;
    for (let i = 0; i < order.length; i++) {
      const stage = order[i];
      this.active = stage;
      try {
        const text = await stage.listen(opts);
        this.failedAt.delete(stage);
        return text;
      } catch (e) {
        if (!engineFailure(e)) throw e;
        lastError = e;
        this.failedAt.set(stage, this.now());
        this.opts.onFallback?.(stage.name, order[i + 1]?.name ?? null);
      }
    }
    throw lastError;
  }

  stop(): void {
    this.active.stop();
  }
  abort(): void {
    for (const s of this.stages) s.abort();
  }
}

/** Speak with the first stage that can speak this language; if every stage fails, resolve silently (the text is on screen). */
export class ChainOutput implements SpeechOutput {
  readonly name: string;
  private failedAt = new Map<SpeechOutput, number>();
  private active: SpeechOutput | null = null;
  private cooldown: number;
  private now: () => number;

  constructor(
    private stages: SpeechOutput[],
    private opts: ChainOptions = {},
  ) {
    this.name = stages[0]?.name ?? 'browser';
    this.cooldown = opts.cooldownMs ?? RETRY_AFTER_MS;
    this.now = opts.now ?? Date.now;
  }

  isSupported(): boolean {
    return true; // worst case the text on screen is the answer
  }

  async speak(text: string, langTag: string): Promise<void> {
    const candidates = this.stages.filter((s) => {
      if (!s.isSupported()) return false;
      const at = this.failedAt.get(s);
      return at === undefined || this.now() - at >= this.cooldown;
    });
    for (let i = 0; i < candidates.length; i++) {
      const stage = candidates[i];
      if (stage.canSpeak && !(await stage.canSpeak(langTag))) {
        recordVoiceCall({ kind: 'tts', engine: stage.name, ms: null, ok: false, error: 'no-voice' });
        continue;
      }
      this.active = stage;
      try {
        await stage.speak(text, langTag);
        this.failedAt.delete(stage);
        return;
      } catch {
        this.failedAt.set(stage, this.now());
        this.opts.onFallback?.(stage.name, candidates[i + 1]?.name ?? null);
      }
    }
    this.active = null; // nobody could speak: the screen shows the sentence
  }

  cancel(): void {
    for (const s of this.stages) s.cancel();
  }
}

/** Records the browser engines in the health record (the server engines record themselves, with real latencies). */
class HealthInput implements SpeechInput {
  readonly name: string;
  constructor(private inner: SpeechInput) {
    this.name = inner.name;
  }
  isSupported() {
    return this.inner.isSupported();
  }
  async listen(opts: ListenOptions): Promise<string> {
    try {
      const text = await this.inner.listen(opts);
      recordVoiceCall({ kind: 'stt', engine: this.name, ms: null, ok: true });
      return text;
    } catch (e) {
      recordVoiceCall({ kind: 'stt', engine: this.name, ms: null, ok: false, error: e instanceof VoiceError ? e.code : 'unknown' });
      throw e;
    }
  }
  stop() {
    this.inner.stop();
  }
  abort() {
    this.inner.abort();
  }
}

class HealthOutput implements SpeechOutput {
  readonly name: string;
  canSpeak?: (langTag: string) => Promise<boolean>;
  constructor(private inner: SpeechOutput) {
    this.name = inner.name;
    if (inner.canSpeak) this.canSpeak = (l) => inner.canSpeak!(l);
  }
  isSupported() {
    return this.inner.isSupported();
  }
  async speak(text: string, langTag: string): Promise<void> {
    await this.inner.speak(text, langTag);
    recordVoiceCall({ kind: 'tts', engine: this.name, ms: null, ok: true });
  }
  cancel() {
    this.inner.cancel();
  }
}

export function createBrowserEngine(): VoiceEngine {
  return { input: new HealthInput(new BrowserSpeechInput()), output: new HealthOutput(new BrowserSpeechOutput()), label: 'browser' };
}

/** `info` is the answer of GET /api/voice. `onFallback` shows "Wispr unavailable, using Sarvam" style notes. */
export function createVoiceEngine(info: VoiceInfo, onFallback: (from: string, to: string | null) => void = () => {}): VoiceEngine {
  // consecutive server engines share one call to /api/stt (the server tries them in order); browser is its own stage
  const inputs: SpeechInput[] = [];
  let group: string[] = [];
  const flush = () => {
    if (group.length) inputs.push(new ServerSpeechInput(group));
    group = [];
  };
  for (const e of info.sttOrder) {
    if (e === 'browser') {
      flush();
      inputs.push(new HealthInput(new BrowserSpeechInput()));
    } else group.push(e);
  }
  flush();
  if (!inputs.some((s) => s.name === 'browser')) inputs.push(new HealthInput(new BrowserSpeechInput()));

  const outputs: SpeechOutput[] = info.ttsOrder.map((e) => (e === 'browser' ? new HealthOutput(new BrowserSpeechOutput()) : new ServerSpeechOutput()));
  if (!outputs.length) outputs.push(new HealthOutput(new BrowserSpeechOutput()));

  const label = inputs[0].name as VoiceEngine['label'];
  return { input: new ChainInput(inputs, { onFallback }), output: new ChainOutput(outputs, { onFallback }), label };
}
