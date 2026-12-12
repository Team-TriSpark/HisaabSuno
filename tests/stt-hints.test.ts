import { describe, expect, it } from 'vitest';
import { sttHints } from '@/lib/voice/hints';
import { DEMO_MEMBERS } from '@/lib/demo';

describe('sttHints', () => {
  it('names first (all scripts), then money words, deduped, at most 50', () => {
    const h = sttHints(DEMO_MEMBERS, 'hi');
    expect(h.slice(0, 2)).toEqual(['सुनीता', 'Sunita']);
    expect(h).toContain('ಲಕ್ಷ್ಮಿ');
    expect(h).toContain('গীতা');
    expect(h).toContain('किश्त');
    expect(new Set(h).size).toBe(h.length);
    expect(h.length).toBeLessThanOrEqual(50);
  });
  it('a regional screen adds its own money words before the Hindi ones', () => {
    const h = sttHints([{ nameHi: 'मीना पाटिल', nameEn: 'Meena Patil' }], 'mr');
    expect(h.indexOf('हप्ता')).toBeLessThan(h.indexOf('किश्त'));
  });
  it('a big roster is capped, names kept', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ nameHi: `नाम${i}`, nameEn: `Name${i}` }));
    const h = sttHints(many);
    expect(h).toHaveLength(50);
    expect(h[0]).toBe('नाम0');
  });
});
