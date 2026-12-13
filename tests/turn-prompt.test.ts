import { describe, expect, it } from 'vitest';
import { turnPrompt } from '@/lib/turn-prompt';
import { callName } from '@/lib/readback';
import { roster } from './helpers';

const R = roster();
const [sunita, , , meena, , , , geeta] = R;

describe('turnPrompt (hands-free meeting: calling the next member)', () => {
  it('calls a Hindi member in Hindi, by the same name the read-back uses', () => {
    const p = turnPrompt(sunita);
    expect(p.lang).toBe('hi');
    expect(p.text.startsWith(callName(sunita))).toBe(true);
    expect(p.text).toContain('आज कितना जमा');
  });

  it('calls Marathi and Bengali members in their own language', () => {
    expect(turnPrompt(meena)).toMatchObject({ lang: 'mr' });
    expect(turnPrompt(meena).text).toContain('आज किती');
    expect(turnPrompt(geeta)).toMatchObject({ lang: 'bn' });
    expect(turnPrompt(geeta).text).toContain('আজ কত টাকা');
  });

  it('calls Kannada and English members in their language', () => {
    expect(turnPrompt({ ...sunita, lang: 'kn' }).lang).toBe('kn');
    expect(turnPrompt({ ...sunita, lang: 'kn' }).text).toContain('ಇವತ್ತು');
    expect(turnPrompt({ ...sunita, lang: 'en' }).text).toContain('how much are you paying today?');
  });

  it('falls back to Hindi for a language-pack member (no unreviewed question)', () => {
    const p = turnPrompt({ ...sunita, lang: 'te' });
    expect(p.lang).toBe('hi');
    expect(p.text).toContain('आज कितना जमा');
  });

  it('never contains a digit (the call carries no money)', () => {
    for (const m of R) expect(turnPrompt(m).text).not.toMatch(/[0-9]/);
  });
});
