import { describe, expect, it } from 'vitest';
import { openDb, seedDemo } from '@/lib/db';
import { meetingState, previewEntry, startMeeting } from '@/lib/service';
import { whyAsked, whyUnclear, whyWarnings } from '@/lib/why-asked';
import type { Warning, WarningCode } from '@/lib/types';

const db = openDb(':memory:');
const gid = seedDemo(db);
const { meeting } = startMeeting(db, '2026-12-12', gid);
const members = meetingState(db, meeting.id).members;
const [sunita, sunaina] = members;
const prev = (memberId: number, text: string) => previewEntry(db, meeting.id, { memberId, text });

describe('whyAsked', () => {
  it('name: two members sound alike', () => {
    const p = prev(members[2].id, 'सुनेना सौ बचत');
    expect(p.needs).toBe('name');
    const [l] = whyAsked(p, members);
    expect(l.hi).toBe("सुना: 'सुनेना सौ बचत' → नाम दो सदस्यों से मिलता है: सुनीता, सुनैना। अंदाज़ा नहीं लगाया।");
    expect(l.en).toContain("Heard: 'सुनेना सौ बचत'");
    expect(l.en).toContain(`${sunita.nameEn.split(' ')[0]}, ${sunaina.nameEn.split(' ')[0]}`);
  });

  it('amount-category: amount with no category word and a loan', () => {
    const p = prev(sunita.id, '500');
    expect(p.needs).toBe('amount-category');
    const [l] = whyAsked(p, members);
    expect(l.hi).toContain("सुना: '500'");
    expect(l.hi).toContain('बचत या किस्त जैसा कोई शब्द नहीं');
    expect(l.en).toContain('no word like savings or instalment');
  });

  it('excess-instalment: more than loan left', () => {
    const p = prev(sunita.id, '9000 किस्त');
    expect(p.needs).toBe('excess-instalment');
    const [l] = whyAsked(p, members);
    expect(l.hi).toContain('बाकी लोन');
    expect(l.en).toContain('more than the loan left');
  });

  it('no question: lists the warnings of the read-back card', () => {
    const p = prev(sunita.id, '100 बचत');
    expect(p.needs).toBeNull();
    const lines = whyAsked(p, members);
    expect(lines).toHaveLength(p.warnings.length);
  });

  it('every warning code has a Hindi and an English rule', () => {
    const codes: WarningCode[] = [
      'instalment_differs', 'instalment_exceeds_loan', 'savings_differs', 'not_said', 'instalment_no_loan',
      'already_entered', 'big_amount', 'unknown_name', 'multiple_members', 'non_integer', 'duplicate_field',
      'loan_request_no_amount', 'extra_amount', 'usual_no_saving',
    ];
    const ws: Warning[] = codes.map((code) => ({ code, params: { usual: 500, loanLeft: 300, weekly: 100, what: 'both', amount: 70000, heard: 'xyz' } }));
    for (const l of whyWarnings(ws)) {
      expect(l.hi.length).toBeGreaterThan(10);
      expect(l.en.length).toBeGreaterThan(10);
      expect(l.hi + l.en).not.toContain('undefined');
    }
  });

  it('unclear transcript, and silence', () => {
    expect(whyUnclear('ummm').hi).toBe("सुना: 'ummm' → इसमें कोई नाम या रकम समझ नहीं आई, इसलिए कुछ नहीं लिखा।");
    expect(whyUnclear('').en).toMatch(/^Heard nothing/);
  });
});
