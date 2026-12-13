import { describe, expect, it } from 'vitest';
import { parseUtterance } from '@/lib/parse/entry';
import { DEMO_MEMBERS } from '@/lib/demo';

const roster = (DEMO_MEMBERS as never[]).map((m: object, i: number) => ({ ...m, id: i + 1 })) as never;
const read = (t: string) => parseUtterance(t, { roster, currentMemberId: 1 } as never);

describe('multi-word absent phrases from language packs', () => {
  it('marks absent for Gujarati and Punjabi two-word forms', () => {
    for (const t of ['આવ્યા નથી', 'આજે આવી નથી', 'ਗੈਰ ਹਾਜ਼ਰ', 'ਅੱਜ ਨਹੀਂ ਆਈ']) expect(read(t).fields, t).toEqual({ absent: true });
  });
  it('needs the words in order and together', () => {
    expect(read('નથી આવ્યા').fields?.absent).not.toBe(true);
    expect(read('ਗੈਰ').fields?.absent).not.toBe(true);
  });
  it('reads Gujarati instalment written in Devanagari (Saaras auto-detect)', () => {
    expect(read('बचत 100 हप्तो 500').fields).toEqual({ savings: 100, instalment: 500 });
  });
});
