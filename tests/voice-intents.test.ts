import { describe, expect, it } from 'vitest';
import { matchHomeCommand, matchNewMember, matchVote } from '@/lib/client/voice-intents';
import { REKHA, roster, SUNITA } from './helpers';

const R = roster();

describe('home voice commands', () => {
  it.each([
    ['मीटिंग शुरू करो', 'start'],
    ['meeting shuru karo', 'start'],
    ['start meeting', 'start'],
    ['मीटिंग', 'start'],
    ['स्कोर बताओ', 'score'],
    ['score batao', 'score'],
    ['रजिस्टर दिखाओ', 'register'],
    ['लोन दिखाओ', 'loans'],
    ['समूह', 'group'],
    ['सीआरपी', 'cluster'],
    ['kuch bhi bolo', 'unknown'],
    ['', 'unknown'],
  ])('%s -> %s', (text, kind) => {
    expect(matchHomeCommand(text, R).kind).toBe(kind);
  });

  it('passbook with a name', () => {
    expect(matchHomeCommand('सुनीता की पासबुक', R)).toEqual({ kind: 'passbook', memberId: SUNITA });
    expect(matchHomeCommand('rekha ka passbook', R)).toEqual({ kind: 'passbook', memberId: REKHA });
  });

  it('a name alone opens her passbook', () => {
    expect(matchHomeCommand('रेखा', R)).toEqual({ kind: 'passbook', memberId: REKHA });
  });

  it('passbook without a name asks', () => {
    expect(matchHomeCommand('पासबुक', R)).toEqual({ kind: 'passbook', memberId: null });
  });
});

describe('loan vote', () => {
  it.each([
    ['मंज़ूर', 'approve'],
    ['मंजूर है', 'approve'],
    ['हाँ', 'approve'],
    ['pass', 'approve'],
    ['नामंज़ूर', 'reject'],
    ['नहीं', 'reject'],
    ['reject', 'reject'],
    ['हाँ नहीं', 'reject'],
    ['पता नहीं क्या', 'reject'],
    ['umm', null],
  ])('%s -> %s', (text, v) => {
    expect(matchVote(text)).toBe(v);
  });
});

describe('new member by voice', () => {
  it('Hindi with savings in words', () => {
    expect(matchNewMember('नया सदस्य पूजा शर्मा, बचत दो हज़ार')).toEqual({ nameHi: 'पूजा शर्मा', savings: 2000, loanLeft: 0 });
  });
  it('roman with savings and loan', () => {
    expect(matchNewMember('new member Pooja Sharma bachat 500 loan 3000')).toEqual({ nameHi: 'Pooja Sharma', savings: 500, loanLeft: 3000 });
  });
  it('name only', () => {
    expect(matchNewMember('नया सदस्य लक्ष्मी')).toEqual({ nameHi: 'लक्ष्मी', savings: 0, loanLeft: 0 });
  });
  it('no name -> null', () => {
    expect(matchNewMember('नया सदस्य बचत 500')).toBeNull();
  });
});
