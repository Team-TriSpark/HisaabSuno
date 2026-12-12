import { describe, expect, it } from 'vitest';
import { parseCommand, parseHomeCommand, type HomeIntent } from '@/lib/commands';
import { romanizeName } from '@/lib/parse/translit';
import { GEETA, KAMLA, LAKSHMI, MEENA, REKHA, SUNAINA, SUNITA, rosterWithLakshmi } from './voice-helpers';

const R = rosterWithLakshmi();
const cmd = (t: string) => parseHomeCommand(t, R);
const type = (t: string) => cmd(t).type;

describe('home commands: start meeting', () => {
  const phrases = [
    'मीटिंग शुरू करो',
    'मीटिंग शुरू करें',
    'मीटिंग शुरू',
    'शुरू करो',
    'नई मीटिंग',
    'नयी मीटिंग शुरू करो',
    'meeting shuru karo',
    'meeting start karo',
    'start meeting',
    'start the meeting',
    'begin meeting',
    'new meeting',
    'meeting chalu karo',
    'start',
    'मीटिंग सुरू करा',
    'মিটিং শুরু করো',
    'ಮೀಟಿಂಗ್ ಶುರು ಮಾಡಿ',
    'ಮೀಟಿಂಗ್ ಪ್ರಾರಂಭಿಸಿ',
  ];
  for (const p of phrases) it(p, () => expect(type(p)).toBe('start_meeting'));
});

describe('home commands: passbook', () => {
  const cases: Array<[string, number | null]> = [
    ['सुनीता की पासबुक', SUNITA],
    ['सुनीता का पासबुक', SUNITA],
    ['सुनीता की पासबुक खोलो', SUNITA],
    ['सुनैना की पासबुक', SUNAINA],
    ['रेखा की पासबुक दिखाओ', REKHA],
    ['open passbook sunita', SUNITA],
    ['sunita ka passbook', SUNITA],
    ['sunita ki passbook dikhao', SUNITA],
    ['kamla ka pass book', KAMLA],
    ['show kamla passbook', KAMLA],
    ['passbook of rekha', REKHA],
    ['मीना यांचे पासबुक', MEENA],
    ['@ গীতা পাসবুক', GEETA],
    ['ಲಕ್ಷ್ಮಿ ಪಾಸ್ಬುಕ್', LAKSHMI],
    ['ಲಕ್ಷ್ಮಿ ಪಾಸ್ ಬುಕ್ ತೋರಿಸಿ', LAKSHMI],
    ['पासबुक', null],
    ['passbook', null],
    ['kisi ka passbook dikhao', null],
  ];
  for (const [t, id] of cases) {
    it(`${t} -> ${id}`, () => {
      const r = cmd(t.replace(/^@ /, ''));
      expect(r.type).toBe('open_passbook');
      expect((r as Extract<HomeIntent, { type: 'open_passbook' }>).memberId).toBe(id);
    });
  }
  it('two members named: asks, with both candidates', () => {
    const r = cmd('सुनीता सुनैना पासबुक') as Extract<HomeIntent, { type: 'open_passbook' }>;
    expect(r.memberId).toBeNull();
    expect(r.candidates?.sort()).toEqual([SUNITA, SUNAINA]);
  });
  it('a name that sounds like two members asks', () => {
    const r = cmd('सुनेना की पासबुक') as Extract<HomeIntent, { type: 'open_passbook' }>;
    expect(r.type).toBe('open_passbook');
    expect(r.memberId === null ? (r.candidates ?? []).length >= 2 : [SUNITA, SUNAINA].includes(r.memberId)).toBe(true);
  });
});

describe('home commands: score, register, loans', () => {
  const score = ['स्कोर बताओ', 'स्कोर', 'हमारा स्कोर बताइए', 'tell score', 'score batao', 'what is our score', 'ग्रेड बताओ', 'grade', 'स्कोर सांगा', 'স্কোর বলো', 'ಸ್ಕೋರ್ ಹೇಳಿ'];
  for (const p of score) it(`score: ${p}`, () => expect(type(p)).toBe('tell_score'));
  const reg = ['रजिस्टर दिखाओ', 'रजिस्टर', 'register dikhao', 'show register', 'open register', 'रजिस्टर दाखवा', 'রেজিস্টার দেখাও', 'ರಿಜಿಸ್ಟರ್ ತೋರಿಸಿ'];
  for (const p of reg) it(`register: ${p}`, () => expect(type(p)).toBe('show_register'));
  const loans = ['लोन दिखाओ', 'लोन', 'show loans', 'loans dikhao', 'कर्ज दाखवा', 'ঋণ দেখাও', 'ಸಾಲ ತೋರಿಸಿ'];
  for (const p of loans) it(`loans: ${p}`, () => expect(type(p)).toBe('show_loans'));
  it('a loan REQUEST is not a home command', () => {
    expect(type('shabnam ko loan chahiye')).toBe('unknown');
    expect(type('5000 loan chahiye')).toBe('unknown');
  });
});

describe('home commands: unknown', () => {
  for (const p of ['', '   ', 'hello', 'kya haal hai', '500 bachat', 'agla', 'haan', 'meeting khatam', 'weather today']) {
    it(JSON.stringify(p), () => expect(type(p)).toBe('unknown'));
  }
});

describe('home commands: add member by voice', () => {
  const add = (t: string) => cmd(t) as Extract<HomeIntent, { type: 'add_member' }>;

  it('नया सदस्य पूजा शर्मा, बचत दो हज़ार', () => {
    const r = add('नया सदस्य पूजा शर्मा, बचत दो हज़ार');
    expect(r.type).toBe('add_member');
    expect(r.nameHi).toBe('पूजा शर्मा');
    expect(r.nameEn).toBe('Pooja Sharma');
    expect(r.savings).toBe(2000);
    expect(r.loanLeft).toBeUndefined();
    expect(r.missingName).toBe(false);
    expect(r.lang).toBe('hi');
  });
  it('with a loan left', () => {
    const r = add('नया सदस्य पूजा शर्मा बचत दो हज़ार लोन पाँच हज़ार बाकी');
    expect(r.savings).toBe(2000);
    expect(r.loanLeft).toBe(5000);
  });
  it('amount before the keyword', () => {
    const r = add('नया सदस्य सीमा 500 बचत');
    expect(r.nameHi).toBe('सीमा');
    expect(r.savings).toBe(500);
  });
  it('name only', () => {
    const r = add('नया सदस्य जोड़ो काजल');
    expect(r.nameHi).toBe('काजल');
    expect(r.nameEn).toBe('Kajal');
    expect(r.savings).toBeUndefined();
  });
  it('a surname like Devi is kept', () => {
    expect(add('नया सदस्य सरिता देवी').nameHi).toBe('सरिता देवी');
  });
  it('roman input keeps the roman name and title-cases it', () => {
    const r = add('add member pooja sharma savings two thousand');
    expect(r.nameEn).toBe('Pooja Sharma');
    expect(r.nameHi).toBeUndefined();
    expect(r.savings).toBe(2000);
  });
  it('naya member in Hinglish', () => {
    const r = add('naya member anita bachat 1500');
    expect(r.nameEn).toBe('Anita');
    expect(r.savings).toBe(1500);
  });
  it('an amount with no word saying what it is is flagged, never assumed', () => {
    const r = add('नया सदस्य पूजा शर्मा 2000');
    expect(r.savings).toBeUndefined();
    expect(r.unpairedAmount).toBe(2000);
  });
  it('no name: asks', () => {
    const r = add('नया सदस्य जोड़ो');
    expect(r.missingName).toBe(true);
    expect(r.nameEn).toBe('');
  });
  it('Kannada name', () => {
    const r = add('ಹೊಸ ಸದಸ್ಯ ಲಕ್ಷ್ಮಿ ಗೌಡ ಉಳಿತಾಯ ಐನೂರು');
    expect(r.lang).toBe('kn');
    expect(r.nameLocal).toBe('ಲಕ್ಷ್ಮಿ ಗೌಡ');
    expect(r.nameHi).toBe('लक्ष्मि गौड');
    expect(r.nameEn).toBe('Lakshmi Gaud');
    expect(r.savings).toBe(500);
  });
  it('Bengali name', () => {
    const r = add('নতুন সদস্য সুমিতা বচত'.replace('বচত', 'সঞ্চয় ১০০'));
    expect(r.lang).toBe('bn');
    expect(r.nameLocal).toBe('সুমিতা');
    expect(r.savings).toBe(100);
  });
  it('Marathi', () => {
    const r = add('नवीन सदस्य सुनंदा बचत पाचशे');
    expect(r.nameHi).toBe('सुनंदा');
    expect(r.savings).toBe(500);
  });
  it('parseCommand is the same function', () => expect(parseCommand).toBe(parseHomeCommand));
  it('the roster is optional', () => expect(parseHomeCommand('स्कोर बताओ').type).toBe('tell_score'));
});

describe('romanizeName', () => {
  const cases: Array<[string, string]> = [
    ['पूजा शर्मा', 'Pooja Sharma'],
    ['सुनीता देवी', 'Suneeta Devi'],
    ['रेखा', 'Rekha'],
    ['कमला', 'Kamla'],
    ['शबनम बानो', 'Shabnam Bano'],
    ['लक्ष्मी', 'Lakshmi'],
    ['गीता महतो', 'Geeta Mahato'],
    ['राम', 'Ram'],
    ['अनीता', 'Aneeta'],
    ['रमेश', 'Ramesh'],
    ['pooja', 'Pooja'],
    ['SHABNAM bano', 'Shabnam Bano'],
    ['', ''],
  ];
  for (const [a, b] of cases) it(`${a || '(empty)'} -> ${b || '(empty)'}`, () => expect(romanizeName(a)).toBe(b));
});
