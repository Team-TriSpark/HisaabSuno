/**
 * Engine order from the environment, shared by the server routes and the client. Pure.
 *
 * STT_ORDER (default `wispr,sarvam,browser`) lists who to try first for speech-to-text. `browser` always stays in the
 * list (last if the owner forgot it): Web Speech is the free fallback. TTS order is fixed by the spec: the browser's
 * own voice when one exists for the language, then Sarvam Bulbul, then text on the screen.
 */

export type SttEngine = 'wispr' | 'sarvam' | 'browser';
export type TtsEngine = 'browser' | 'sarvam';

export const DEFAULT_STT_ORDER: SttEngine[] = ['wispr', 'sarvam', 'browser'];
export const DEFAULT_TTS_ORDER: TtsEngine[] = ['browser', 'sarvam'];

/** "sarvam, WISPR ,browser" -> ['sarvam','wispr','browser']. Unknown names and repeats are dropped. */
export function parseSttOrder(value: string | undefined): SttEngine[] {
  const out: SttEngine[] = [];
  for (const raw of (value ?? '').split(/[\s,;]+/)) {
    const w = raw.trim().toLowerCase();
    if ((w === 'wispr' || w === 'sarvam' || w === 'browser') && !out.includes(w)) out.push(w);
  }
  if (!out.length) return [...DEFAULT_STT_ORDER];
  if (!out.includes('browser')) out.push('browser');
  return out;
}

export function parseTtsOrder(value: string | undefined): TtsEngine[] {
  const out: TtsEngine[] = [];
  for (const raw of (value ?? '').split(/[\s,;]+/)) {
    const w = raw.trim().toLowerCase();
    if ((w === 'browser' || w === 'sarvam') && !out.includes(w)) out.push(w);
  }
  return out.length ? out : [...DEFAULT_TTS_ORDER];
}

export interface VoiceInfo {
  /** first engine the client will try for listening: "wispr" | "sarvam" | "browser" */
  engine: SttEngine;
  sarvamKeySet: boolean;
  wisprKeySet: boolean;
  /** effective order: keyed server engines in STT_ORDER order, plus browser */
  sttOrder: SttEngine[];
  ttsOrder: TtsEngine[];
}

/** Which engines can actually run, given the keys. Never contains a key. */
export function voiceInfo(env: Record<string, string | undefined>): VoiceInfo {
  const sarvamKeySet = Boolean((env.SARVAM_API_KEY ?? '').trim());
  const wisprKeySet = Boolean((env.WISPR_API_KEY ?? '').trim());
  const sttOrder = parseSttOrder(env.STT_ORDER).filter((e) => e === 'browser' || (e === 'wispr' ? wisprKeySet : sarvamKeySet));
  const ttsOrder = parseTtsOrder(env.TTS_ORDER).filter((e) => e === 'browser' || sarvamKeySet);
  return { engine: sttOrder[0], sarvamKeySet, wisprKeySet, sttOrder, ttsOrder };
}
