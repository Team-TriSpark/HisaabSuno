/** Roster import: pasted or uploaded member lists become group members; nothing is ever invented or rounded. */
import { describe, expect, it } from 'vitest';
import { openDb } from '@/lib/db';
import { groupExport } from '@/lib/export';
import { createGroup, MAX_MEMBERS, cleanMember } from '@/lib/groups';
import { parseRoster, ROSTER_MAX_MEMBERS } from '@/lib/roster-import';

describe('parseRoster', () => {
  it('keeps the cap equal to the server cap', () => {
    expect(ROSTER_MAX_MEMBERS).toBe(MAX_MEMBERS);
  });

  it('reads an Excel paste (tabs) with an English header', () => {
    const r = parseRoster('Name\tSavings\tLoan outstanding\tInstalment\nSunita Devi\t2300\t3500\t250\nMeena\t1800\t\t\n');
    expect(r.problems).toMatchObject([]);
    expect(r.members).toEqual([
      { nameHi: 'Sunita Devi', nameEn: 'Sunita Devi', savings: 2300, loanLeft: 3500, usualInstalment: 250 },
      { nameHi: 'Meena', nameEn: 'Meena', savings: 1800 },
    ]);
  });

  it('reads a CSV with a Hindi header; Devanagari names go to nameHi', () => {
    const r = parseRoster('सदस्य का नाम,बचत,बाकी लोन,किस्त,भाषा\nसुनीता देवी,2300,3500,250,हिंदी\nलक्ष्मी,500,0,,Marathi');
    expect(r.problems).toMatchObject([]);
    expect(r.members[0]).toEqual({ nameHi: 'सुनीता देवी', nameEn: 'सुनीता देवी', savings: 2300, loanLeft: 3500, usualInstalment: 250, lang: 'hi' });
    expect(r.members[1]).toMatchObject({ nameHi: 'लक्ष्मी', savings: 500, loanLeft: 0, lang: 'mr' });
  });

  it('with no header: name, savings, loan left', () => {
    const r = parseRoster('Sunita Devi,2300,3500\nपूजा,100');
    expect(r.members).toEqual([
      { nameHi: 'Sunita Devi', nameEn: 'Sunita Devi', savings: 2300, loanLeft: 3500 },
      { nameHi: 'पूजा', nameEn: 'पूजा', savings: 100 },
    ]);
  });

  it('accepts rupee signs, commas and /- but nothing else', () => {
    const r = parseRoster('a,₹2,300,x\n'.replace('₹2,300', '"₹2,300"'));
    expect(r.members[0].savings).toBe(2300);
    const t = parseRoster('Name\tSavings\tLoan\nA\t2,300.00\t2300/-\nB\tRs. 1,00,000\t₹ 50\nC\t०५००\t-');
    expect(t.problems).toMatchObject([]);
    expect(t.members.map((m) => [m.savings, m.loanLeft])).toEqual([[2300, 2300], [100000, 50], [500, undefined]]);
  });

  it('a bad, fractional or negative amount is left out and reported, never rounded', () => {
    const r = parseRoster('Name\tSavings\tLoan\nA\t12.5\t100\nB\tabc\t-40\nC\t10\t1e3');
    expect(r.members.map((m) => [m.savings, m.loanLeft])).toEqual([[undefined, 100], [undefined, undefined], [10, undefined]]);
    expect(r.problems.map((p) => p.row)).toEqual([2, 3, 3, 4]);
    expect(r.problems[0].message).toMatch(/whole rupees/);
    expect(r.problems[2].message).toMatch(/negative/);
  });

  it('flags a duplicate name but keeps both', () => {
    const r = parseRoster('Name,Savings\nSunita,10\nSunita,20');
    expect(r.members).toHaveLength(2);
    expect(r.problems).toMatchObject([{ row: 3, message: expect.stringMatching(/same name as row 2/) }]);
  });

  it('skips blank lines and keeps row numbers true to the paste', () => {
    const r = parseRoster('\n\nName,Savings\n\nA,1\n   ,  \nB,x\n\n');
    expect(r.members.map((m) => m.nameHi)).toEqual(['A', 'B']);
    expect(r.problems).toMatchObject([{ row: 7, message: expect.stringMatching(/savings/) }]);
  });

  it('caps at the group limit with one note', () => {
    const text = Array.from({ length: 65 }, (_, i) => `Member ${i + 1},${i}`).join('\n');
    const r = parseRoster(text);
    expect(r.members).toHaveLength(ROSTER_MAX_MEMBERS);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toMatchObject({ row: ROSTER_MAX_MEMBERS + 1 });
  });

  it('maps language codes and names; an unknown one defaults to Hindi with a note', () => {
    const r = parseRoster('Name,Language\nA,hi\nB,Kannada\nC,ಕನ್ನಡ\nD,Telugu\nE,klingon\nF,English');
    expect(r.members.map((m) => m.lang)).toEqual(['hi', 'kn', 'kn', 'te', 'hi', 'en']);
    expect(r.problems).toMatchObject([{ row: 6, message: expect.stringMatching(/klingon/) }]);
  });

  it('a regional-script name with no language cell gets its script language', () => {
    expect(parseRoster('ಲಕ್ಷ್ಮಿ,100').members[0]).toMatchObject({ lang: 'kn', savings: 100 });
  });

  it('a row with no name is skipped and reported', () => {
    const r = parseRoster('Name,Savings\n,100\nA,5');
    expect(r.members).toHaveLength(1);
    expect(r.problems).toMatchObject([{ row: 2, message: expect.stringMatching(/no name/) }]);
  });

  it('empty input gives nothing', () => {
    expect(parseRoster('  \n ')).toEqual({ members: [], problems: [] });
  });

  it('round trip: our own group export imports back, and createGroup accepts it', () => {
    const db = openDb(':memory:');
    const { groupId } = createGroup(db, {
      name: 'G',
      weeklySaving: 50,
      pin: '1234',
      members: [
        { nameHi: 'सुनीता देवी', nameEn: 'Sunita Devi', savings: 2300, loanLeft: 3500 },
        { nameHi: 'पूजा', savings: 100 },
        { nameHi: 'Meena, "Didi"', savings: 7 },
      ],
    });
    const csv = groupExport(db, groupId, 'csv').body;
    const r = parseRoster(csv);
    expect(r.problems).toMatchObject([]);
    expect(r.members).toEqual([
      { nameHi: 'सुनीता देवी', nameEn: 'Sunita Devi', savings: 2300, loanLeft: 3500 },
      { nameHi: 'पूजा', nameEn: 'पूजा', savings: 100, loanLeft: 0 },
      { nameHi: 'Meena, "Didi"', nameEn: 'Meena, "Didi"', savings: 7, loanLeft: 0 },
    ]);
    for (const m of r.members) expect(() => cleanMember(m)).not.toThrow();
  });
});

describe('parseRoster Hindi notes', () => {
  it('gives every problem a Hindi note for the Hindi screen', () => {
    const r = parseRoster('नाम\tबचत\tभाषा\nसुनीता\t90.5\tklingon\nसुनीता\t100\thi\n\t100\thi');
    expect(r.problems.length).toBeGreaterThanOrEqual(3);
    for (const p of r.problems) expect(p.messageHi).toMatch(/[ऀ-ॿ]/);
  });
});
