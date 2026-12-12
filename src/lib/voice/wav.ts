/**
 * Tiny WAV toolkit, pure and dependency-free. Wispr Flow's API takes ONLY base64 16 kHz PCM16 WAV (see
 * docs/WISPR_FACTS.md), while a phone's MediaRecorder gives WebM/Opus. The browser converts with these helpers; the
 * server uses parseWav/normalizeWav16k to check what it was sent and to fix a wrong sample rate or stereo.
 */

export const WAV_RATE = 16000;

export interface ParsedWav {
  sampleRate: number;
  channels: number;
  /** interleaved PCM16 samples */
  samples: Int16Array;
}

/** PCM16 little-endian WAV bytes for mono samples. `samples` may be float [-1, 1] or already Int16. */
export function encodeWav(samples: Float32Array | Int16Array, sampleRate: number): Uint8Array {
  const n = samples.length;
  const out = new Uint8Array(44 + n * 2);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true); // fmt chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // byte rate
  v.setUint16(32, 2, true); // block align
  v.setUint16(34, 16, true); // bits
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    let s: number;
    if (samples instanceof Int16Array) s = samples[i];
    else {
      const x = Math.max(-1, Math.min(1, samples[i]));
      s = x < 0 ? Math.round(x * 0x8000) : Math.round(x * 0x7fff);
    }
    v.setInt16(44 + i * 2, s, true);
  }
  return out;
}

/** True when the bytes start like a WAV file. */
export function isWav(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.subarray(8, 12)) === 'WAVE'
  );
}

/** Parse a PCM16 WAV. Returns null for anything else (other codecs, truncated files). */
export function parseWav(bytes: Uint8Array): ParsedWav | null {
  if (!isWav(bytes)) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 12;
  let fmt: { format: number; channels: number; rate: number; bits: number } | null = null;
  while (pos + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.subarray(pos, pos + 4));
    let size = v.getUint32(pos + 4, true);
    const body = pos + 8;
    if (id === 'fmt ' && body + 16 <= bytes.length) {
      fmt = {
        format: v.getUint16(body, true),
        channels: v.getUint16(body + 2, true),
        rate: v.getUint32(body + 4, true),
        bits: v.getUint16(body + 14, true),
      };
    } else if (id === 'data') {
      if (!fmt || fmt.format !== 1 || fmt.bits !== 16 || fmt.channels < 1 || fmt.rate < 1) return null;
      // streamed WAVs may carry 0 or 0xFFFFFFFF as the size: take what is there
      if (size === 0 || body + size > bytes.length) size = bytes.length - body;
      const count = Math.floor(size / 2);
      const samples = new Int16Array(count);
      for (let i = 0; i < count; i++) samples[i] = v.getInt16(body + i * 2, true);
      return { sampleRate: fmt.rate, channels: fmt.channels, samples };
    }
    pos = body + size + (size % 2);
  }
  return null;
}

/** Average the channels of interleaved samples into one. */
export function toMono(samples: Int16Array, channels: number): Int16Array {
  if (channels <= 1) return samples;
  const n = Math.floor(samples.length / channels);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += samples[i * channels + c];
    out[i] = Math.round(sum / channels);
  }
  return out;
}

/** Linear-interpolation resampler. Good enough for speech going to a recogniser. */
export function resample(input: Int16Array | Float32Array, from: number, to: number): Float32Array {
  const isInt = input instanceof Int16Array;
  const get = (i: number) => (isInt ? (input as Int16Array)[i] / 0x8000 : (input as Float32Array)[i]);
  if (from === to) return Float32Array.from({ length: input.length }, (_, i) => get(i));
  const n = Math.max(0, Math.round((input.length * to) / from));
  const out = new Float32Array(n);
  const ratio = from / to;
  for (let i = 0; i < n; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = pos - i0;
    out[i] = get(i0) * (1 - frac) + get(i1) * frac;
  }
  return out;
}

/**
 * Whatever PCM16 WAV came in -> mono 16 kHz PCM16 WAV (Wispr's required input). Returns null when the bytes are not a
 * PCM16 WAV: the caller then skips Wispr and lets another engine take the original bytes.
 */
export function normalizeWav16k(bytes: Uint8Array): Uint8Array | null {
  const wav = parseWav(bytes);
  if (!wav) return null;
  if (wav.sampleRate === WAV_RATE && wav.channels === 1) return bytes;
  const mono = toMono(wav.samples, wav.channels);
  return encodeWav(resample(mono, wav.sampleRate, WAV_RATE), WAV_RATE);
}

/** Duration in seconds of a parsed WAV. */
export function wavSeconds(w: ParsedWav): number {
  return w.samples.length / w.channels / w.sampleRate;
}

/** base64 of bytes, in the browser and in Node. */
export function toBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}
