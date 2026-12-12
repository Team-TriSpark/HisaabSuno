import { describe, expect, it } from 'vitest';
import { parseVote, voteQuestion, voteResult, voteUnclear } from '@/lib/parse/vote';
import { GEETA, LAKSHMI, MEENA, REKHA, rosterWithLakshmi } from './voice-helpers';
import type { Lang } from '@/lib/types';

describe('parseVote: approve', () => {
  const yes: Array<[string, Lang]> = [
    ['मंज़ूर', 'hi'],
    ['मंजूर', 'hi'],
    ['मंज़ूर है', 'hi'],
    ['manzoor', 'hi'],
    ['manjoor hai', 'hi'],
    ['हाँ', 'hi'],
    ['हां मंज़ूर', 'hi'],
    ['haan', 'hi'],
    ['haan ji manzoor', 'hi'],
    ['pass', 'hi'],
    ['loan pass kar do', 'hi'],
    ['de do', 'hi'],
    ['loan de do', 'hi'],
    ['dedo', 'hi'],
    ['sahi hai', 'hi'],
    ['theek hai', 'hi'],
    ['ठीक है', 'hi'],
    ['approve', 'en'],
    ['approved', 'en'],
    ['yes', 'en'],
    ['yes approve it', 'en'],
    ['ok', 'en'],
    ['okay approve', 'en'],
    ['होय', 'mr'],
    ['मंजूर आहे', 'mr'],
    ['हो मंजूर', 'mr'],
    ['হ্যাঁ', 'bn'],
    ['মঞ্জুর', 'bn'],
    ['ঠিক আছে', 'bn'],
    ['অনুমোদন', 'bn'],
    ['ಹೌದು', 'kn'],
    ['ಮಂಜೂರು', 'kn'],
    ['ಸರಿ', 'kn'],
    ['ಒಪ್ಪಿಗೆ', 'kn'],
    ['ಆಯ್ತು', 'kn'],
  ];
  for (const [t, l] of yes) it(`${t} (${l})`, () => expect(parseVote(t, l)).toBe('approve'));
});

describe('parseVote: reject', () => {
  const no: Array<[string, Lang]> = [
    ['नामंज़ूर', 'hi'],
    ['नामंजूर', 'hi'],
    ['namanzoor', 'hi'],
    ['नहीं', 'hi'],
    ['nahi', 'hi'],
    ['nahin nahin', 'hi'],
    ['मना', 'hi'],
    ['reject', 'en'],
    ['rejected', 'en'],
    ['no', 'en'],
    ['decline it', 'en'],
    ['na manzoor', 'hi'],
    ['ना मंज़ूर', 'hi'],
    ['manzoor nahi', 'hi'],
    ['मंज़ूर नहीं', 'hi'],
    ['approve nahi', 'hi'],
    ['not approved', 'en'],
    ['loan nahi dena', 'hi'],
    ['नको', 'mr'],
    ['नामंजूर', 'mr'],
    ['না', 'bn'],
    ['নামঞ্জুর', 'bn'],
    ['বাতিল', 'bn'],
    ['ಇಲ್ಲ', 'kn'],
    ['ಬೇಡ', 'kn'],
    ['ತಿರಸ್ಕಾರ', 'kn'],
    ['ನಾಮಂಜೂರು', 'kn'],
  ];
  for (const [t, l] of no) it(`${t} (${l})`, () => expect(parseVote(t, l)).toBe('reject'));
});

describe('parseVote: not clear -> null (ask again)', () => {
  const unclear = ['', '   ', 'haan nahi', 'हाँ नहीं', 'yes no', 'hmm', 'kitna', '5000', 'pata nahi hai', 'sunita', 'do', 'de', 'kal batate hain', '???'];
  for (const t of unclear) it(JSON.stringify(t), () => expect(parseVote(t, 'hi')).toBeNull());
  it('"pata nahi" (do not know) is a no-word with nothing to approve: reject is NOT inferred silently? it is, but never an approve', () => {
    expect(parseVote('pata nahi', 'hi')).not.toBe('approve');
  });
});

describe('every language word works in every group', () => {
  it('a Marathi group answering in Hindi', () => expect(parseVote('हाँ', 'mr')).toBe('approve'));
  it('a Kannada group answering in English', () => expect(parseVote('reject', 'kn')).toBe('reject'));
  it('lang is optional', () => expect(parseVote('approve')).toBe('approve'));
});

describe('vote question and result templates', () => {
  const R = rosterWithLakshmi();
  const by = (id: number) => R.find((m) => m.id === id)!;

  it('Hindi, the spec example shape', () => {
    const q = voteQuestion(by(REKHA), 5000);
    expect(q.text).toBe('रेखा जी ने 5,000 रुपये का लोन माँगा है। मंज़ूर?');
    expect(q.speech).toBe('रेखा जी ने 5000 रुपये का लोन माँगा है। मंज़ूर?');
    expect(q.lang).toBe('hi');
  });
  it('Marathi', () => {
    expect(voteQuestion(by(MEENA), 5000).text).toBe('मीना ताई यांनी 5,000 रुपयांचे कर्ज मागितले आहे. मंजूर?');
  });
  it('Bengali', () => {
    expect(voteQuestion(by(GEETA), 5000).text).toBe('গীতা দি 5,000 টাকা ঋণ চেয়েছেন। মঞ্জুর?');
  });
  it('Kannada', () => {
    expect(voteQuestion(by(LAKSHMI), 5000).text).toBe('ಲಕ್ಷ್ಮಿ ಅವರೇ 5,000 ರೂಪಾಯಿ ಸಾಲ ಕೇಳಿದ್ದಾರೆ. ಮಂಜೂರು?');
  });
  it('English', () => {
    expect(voteQuestion(by(REKHA), 5000, 'en').text).toBe('Rekha ji has asked for a loan of 5,000 rupees. Approve?');
  });
  it('the language can be overridden (English screen)', () => {
    expect(voteQuestion(by(LAKSHMI), 1200, 'en').lang).toBe('en');
  });
  it('every question ends by asking, in its own script', () => {
    for (const m of R) {
      const q = voteQuestion(m, 2500);
      expect(q.text.endsWith('?')).toBe(true);
      expect(q.speech).toContain('2500');
      expect(q.text).toContain('2,500');
    }
  });
  it('results', () => {
    expect(voteResult(by(REKHA), 5000, 'approve').text).toBe('रेखा जी का 5,000 रुपये का लोन मंज़ूर हुआ।');
    expect(voteResult(by(REKHA), 5000, 'reject').text).toBe('रेखा जी का 5,000 रुपये का लोन नामंज़ूर हुआ।');
    expect(voteResult(by(REKHA), 5000, 'approve', 'en').text).toBe("Rekha ji's loan of 5,000 rupees is approved.");
    expect(voteResult(by(LAKSHMI), 5000, 'reject').text).toContain('ನಾಮಂಜೂರಾಯಿತು');
    expect(voteResult(by(GEETA), 5000, 'approve').text).toContain('মঞ্জুর হয়েছে');
    expect(voteResult(by(MEENA), 5000, 'approve').text).toContain('मंजूर झाले');
  });
  it('unclear answers have a line in every language', () => {
    for (const l of ['hi', 'mr', 'bn', 'kn', 'en'] as Lang[]) expect(voteUnclear(l).length).toBeGreaterThan(5);
  });
  it('a vote question is answered by the vote parser round trip', () => {
    // what the app says ends in the word she will repeat
    expect(parseVote('मंज़ूर', 'hi')).toBe('approve');
    expect(parseVote('नामंज़ूर', 'hi')).toBe('reject');
  });
});
