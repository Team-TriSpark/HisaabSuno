import { describe, expect, it } from 'vitest';
import { answerQuestion, type AnswerData, type AskIntent } from '@/lib/answers';
import { parseHomeCommand, type HomeIntent } from '@/lib/commands';
import { pendingMemberIds } from '@/lib/service';
import { GEETA, KAMLA, MEENA, REKHA, SUNAINA, SUNITA, LAKSHMI, rosterWithLakshmi } from './voice-helpers';

const R = rosterWithLakshmi();
const parse = (t: string) => parseHomeCommand(t, R);

const closedData = (): AnswerData => ({
  members: R,
  totalSavings: 15000,
  loansOutstanding: 18500,
  openMeeting: null,
  afterToday: null,
});
const openData = (): AnswerData => ({
  members: R,
  totalSavings: 15000,
  loansOutstanding: 18500,
  openMeeting: { totals: { savings: 800, instalment: 1500, interest: 0, fine: 20, loanRequest: 0, present: 3, absent: 0, disbursed: 0 }, expected: 2320 },
  afterToday: {
    totalSavings: 15800,
    loansOutstanding: 17000,
    members: { [SUNITA]: { savings: 2400, loanLeft: 3000 } },
    pendingIds: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  },
});

describe('parseHomeCommand: questions', () => {
  const bal: Array<[string, number, string]> = [
    ['सुनीता की बचत कितनी है', SUNITA, 'savings'],
    ['रेखा का लोन कितना बाकी है', REKHA, 'loan'],
    ["Meena's savings", MEENA, 'savings'],
    ['Sunita ka hisaab batao', SUNITA, 'both'],
    ['sunita ka loan kitna baki hai', SUNITA, 'loan'],
    ['how much savings does rekha have', REKHA, 'savings'],
    ['sunaina ki savings kitni', SUNAINA, 'savings'],
    ['मीना ची बचत किती', MEENA, 'savings'],
    ['গীতার সঞ্চয় কত', GEETA, 'savings'],
    ['গীতার ঋণ কত বাকি', GEETA, 'loan'],
    ['ಲಕ್ಷ್ಮಿ ಉಳಿತಾಯ ಎಷ್ಟು', LAKSHMI, 'savings'],
    ['ಲಕ್ಷ್ಮಿ ಸಾಲ ಎಷ್ಟು ಬಾಕಿ', LAKSHMI, 'loan'],
  ];
  for (const [t, id, what] of bal) {
    it(`${t} -> balance ${id} ${what}`, () => {
      expect(parse(t)).toEqual({ type: 'ask_balance', memberId: id, what });
    });
  }

  const today = ['आज कितना जमा हुआ', 'aaj ka total', "today's collection", 'आज कितनी बचत आई', 'आज किती जमा झाले', 'আজ কত জমা হয়েছে', 'ಇಂದು ಎಷ್ಟು ಜಮಾ ಆಯಿತು', 'how much today'];
  for (const t of today) it(`${t} -> ask_today`, () => expect(parse(t).type).toBe('ask_today'));

  const group: Array<[string, string]> = [
    ['समूह की कुल बचत कितनी है', 'savings'],
    ['total savings', 'savings'],
    ['कुल लोन कितना बाकी', 'loan'],
    ['group total loan', 'loan'],
    ['एकूण बचत किती', 'savings'],
    ['মোট সঞ্চয় কত', 'savings'],
    ['ಒಟ್ಟು ಉಳಿತಾಯ ಎಷ್ಟು', 'savings'],
    ['kul bachat kitni hai', 'savings'],
  ];
  for (const [t, what] of group) it(`${t} -> group ${what}`, () => expect(parse(t)).toEqual({ type: 'ask_group_totals', what }));

  const pending = ['किसकी एंट्री बाकी है', 'who is left', 'kiski entry baki hai', 'कोणाची नोंद बाकी आहे', 'কার এন্ট্রি বাকি', 'ಯಾರ ಎಂಟ್ರಿ ಬಾಕಿ ಇದೆ'];
  for (const t of pending) it(`${t} -> ask_pending`, () => expect(parse(t).type).toBe('ask_pending'));

  it('"hisaab batao" with no name asks whose', () => {
    expect(parse('hisaab batao')).toEqual({ type: 'ask_balance', memberId: null, what: 'both' });
  });
  it('two names: candidates', () => {
    const r = parse('सुनीता सुनैना की बचत कितनी है') as Extract<HomeIntent, { type: 'ask_balance' }>;
    expect(r.type).toBe('ask_balance');
    expect(r.memberId).toBeNull();
    expect(r.candidates?.sort()).toEqual([SUNITA, SUNAINA]);
  });
  it('existing intents are unchanged', () => {
    expect(parse('सुनीता की पासबुक')).toMatchObject({ type: 'open_passbook', memberId: SUNITA });
    expect(parse('पासबुक')).toMatchObject({ type: 'open_passbook', memberId: null });
    expect(parse('मीटिंग शुरू करो').type).toBe('start_meeting');
    expect(parse('लोन दिखाओ').type).toBe('show_loans');
    expect(parse('स्कोर बताओ').type).toBe('tell_score');
    expect(parse('start meeting').type).toBe('start_meeting');
    expect(parse('नया सदस्य पूजा शर्मा, बचत दो हज़ार').type).toBe('add_member');
  });
});

const ask = (t: string): AskIntent => parse(t) as AskIntent;

describe('answers: one member, in her language', () => {
  it('Hindi member, savings', () => {
    const a = answerQuestion(ask('सुनीता की बचत कितनी है'), closedData(), 'en');
    expect(a.lang).toBe('hi');
    expect(a.textHi).toBe('सुनीता जी, आपकी कुल बचत 2,300 रुपये है।');
    expect(a.textEn).toBe('Sunita ji, your total savings are 2,300 rupees.');
    expect(a.speech).toBe('सुनीता जी, आपकी कुल बचत 2300 रुपये है।');
  });
  it('Hindi member, loan', () => {
    const a = answerQuestion(ask('रेखा का लोन कितना बाकी है'), closedData());
    expect(a.textHi).toBe('रेखा जी, आपका बाकी लोन 6,000 रुपये है।');
    expect(a.textEn).toBe('Rekha ji, your loan left is 6,000 rupees.');
  });
  it('no loan', () => {
    const a = answerQuestion(ask('sunaina ka loan kitna baki hai'), closedData());
    expect(a.textHi).toBe('सुनैना जी, आपका कोई लोन बाकी नहीं है।');
    expect(a.textEn).toBe('Sunaina ji, you have no loan left.');
  });
  it('both uses the passbook wording', () => {
    const a = answerQuestion(ask('Sunita ka hisaab batao'), closedData());
    expect(a.textHi).toBe('सुनीता जी, अब आपकी कुल बचत 2,300 रुपये और बाकी लोन 3,500 रुपये है।');
    expect(a.speech).toBe('सुनीता जी, अब आपकी कुल बचत 2300 रुपये और बाकी लोन 3500 रुपये है।');
  });
  it('Marathi member is answered in Marathi', () => {
    const a = answerQuestion(ask('मीना ची बचत किती'), closedData());
    expect(a.lang).toBe('mr');
    expect(a.speech).toBe('मीना ताई, तुमची एकूण बचत 1500 रुपये आहे.');
    expect(a.textHi).toBe('मीना जी, आपकी कुल बचत 1,500 रुपये है।');
  });
  it('Bengali member', () => {
    const a = answerQuestion(ask('গীতার ঋণ কত বাকি'), closedData());
    expect(a.lang).toBe('bn');
    expect(a.speech).toBe('গীতা দি, আপনার কোনো ঋণ বাকি নেই।');
  });
  it('Kannada member', () => {
    const a = answerQuestion(ask('ಲಕ್ಷ್ಮಿ ಉಳಿತಾಯ ಎಷ್ಟು'), closedData());
    expect(a.lang).toBe('kn');
    expect(a.speech).toBe('ಲಕ್ಷ್ಮಿ ಅವರೇ, ನಿಮ್ಮ ಒಟ್ಟು ಉಳಿತಾಯ 1200 ರೂಪಾಯಿ.');
  });
  it('uses balances after today when a meeting is open', () => {
    const a = answerQuestion(ask('सुनीता की बचत कितनी है'), openData());
    expect(a.speech).toBe('सुनीता जी, आपकी कुल बचत 2400 रुपये है।');
  });
  it('unknown member asks for a name', () => {
    const a = answerQuestion({ type: 'ask_balance', memberId: null, what: 'both' }, closedData());
    expect(a.textHi).toBe('किसका हिसाब? नाम बताइए।');
    expect(a.textEn).toBe('Whose balance? Please say a name.');
    expect(a.needsMember).toBe(true);
  });
  it('two members match: asks which, lists them', () => {
    const a = answerQuestion(ask('सुनीता सुनैना की बचत कितनी है'), closedData());
    expect(a.candidates?.sort()).toEqual([SUNITA, SUNAINA]);
    expect(a.textHi).toBe('कई नाम मिलते हैं: सुनीता देवी या सुनैना कुमारी। किसका?');
    expect(a.textEn).toBe('More than one match: Sunita Devi or Sunaina Kumari. Which one?');
  });
});

describe('answers: today', () => {
  it('no open meeting says so', () => {
    const a = answerQuestion({ type: 'ask_today' }, closedData());
    expect(a.textHi).toBe('अभी कोई मीटिंग खुली नहीं है।');
    expect(a.textEn).toBe('No meeting is open right now.');
  });
  it('open meeting: totals and expected cash', () => {
    const a = answerQuestion({ type: 'ask_today' }, openData());
    expect(a.textHi).toBe('आज की मीटिंग में बचत 800 रुपये, किस्त 1,500 रुपये और जुर्माना 20 रुपये जमा हुई। कुल कैश 2,320 रुपये होना चाहिए।');
    expect(a.textEn).toBe("In today's meeting: savings 800 rupees, instalments 1,500 rupees and fines 20 rupees collected. Expected cash is 2,320 rupees.");
    expect(a.speech).toBe(a.textHi.replace(/(\d),(\d)/g, '$1$2'));
    expect(answerQuestion({ type: 'ask_today' }, openData(), 'en').speech).toBe(a.textEn.replace(/(\d),(\d)/g, '$1$2'));
  });
  it('open but empty', () => {
    const d = openData();
    d.openMeeting!.totals = { ...d.openMeeting!.totals, savings: 0, instalment: 0, fine: 0 };
    expect(answerQuestion({ type: 'ask_today' }, d).textHi).toBe('आज अभी तक कुछ जमा नहीं हुआ।');
  });
});

describe('answers: group totals', () => {
  it('no meeting', () => {
    const a = answerQuestion({ type: 'ask_group_totals', what: 'savings' }, closedData());
    expect(a.textHi).toBe('समूह की कुल बचत 15,000 रुपये है।');
    expect(a.textEn).toBe("The group's total savings are 15,000 rupees.");
    const l = answerQuestion({ type: 'ask_group_totals', what: 'loan' }, closedData());
    expect(l.textHi).toBe('समूह का कुल बाकी लोन 18,500 रुपये है।');
    expect(l.textEn).toBe('The total loan left is 18,500 rupees.');
    const b = answerQuestion({ type: 'ask_group_totals', what: 'both' }, closedData());
    expect(b.textHi).toBe('समूह की कुल बचत 15,000 रुपये है और बाकी लोन 18,500 रुपये है।');
  });
  it('with an open meeting uses afterToday and says so', () => {
    const a = answerQuestion({ type: 'ask_group_totals', what: 'savings' }, openData());
    expect(a.textHi).toBe('आज की मीटिंग जोड़कर, समूह की कुल बचत 15,800 रुपये है।');
    expect(a.textEn).toBe("Including today's meeting, the group's total savings are 15,800 rupees.");
    expect(answerQuestion({ type: 'ask_group_totals', what: 'loan' }, openData()).textHi).toBe('आज की मीटिंग जोड़कर, समूह का कुल बाकी लोन 17,000 रुपये है।');
  });
});

describe('answers: pending', () => {
  it('no meeting', () => {
    expect(answerQuestion({ type: 'ask_pending' }, closedData()).textHi).toBe('अभी कोई मीटिंग खुली नहीं है।');
  });
  it('more than six: six names then "और N"', () => {
    const a = answerQuestion({ type: 'ask_pending' }, openData());
    expect(a.textHi).toBe('सुनीता, सुनैना, रेखा, मीना, कमला, रानी और 3 अन्य की एंट्री बाकी है।');
    expect(a.textEn).toBe('Sunita, Sunaina, Rekha, Meena, Kamla, Rani and 3 more have no entry yet.');
  });
  it('a few', () => {
    const d = openData();
    d.afterToday!.pendingIds = [KAMLA, REKHA];
    expect(answerQuestion({ type: 'ask_pending' }, d).textHi).toBe('कमला और रेखा की एंट्री बाकी है।');
    d.afterToday!.pendingIds = [KAMLA];
    expect(answerQuestion({ type: 'ask_pending' }, d, 'en').speech).toBe('Kamla has no entry yet.');
  });
  it('everyone done', () => {
    const d = openData();
    d.afterToday!.pendingIds = [];
    expect(answerQuestion({ type: 'ask_pending' }, d).textHi).toBe('सबकी एंट्री हो चुकी है।');
  });
});

describe('pendingMemberIds', () => {
  it('members with no entry, in roll order; an absent entry counts as done', () => {
    expect(pendingMemberIds([{ id: 1 }, { id: 2 }, { id: 3 }], [{ memberId: 2 }])).toEqual([1, 3]);
    expect(pendingMemberIds([{ id: 1 }], [{ memberId: 1 }])).toEqual([]);
  });
});
