import { describe, expect, it } from 'vitest';
import type { ClusterGroup, Score } from '@/lib/client/api';
import { countValue, daysSince, partTone, scoreSpeech, sortForVisits, splitWords, visitReasons, whatsappUrl, wordIndexAt } from '@/lib/client/view';

const today = new Date('2026-12-12T10:00:00');
const g = (o: Partial<ClusterGroup>): ClusterGroup => ({
  id: 1, name: 'G', village: null, lastMeeting: '2026-12-10', score: 85, grade: 'A', cashMismatches: 0, overdueMembers: 0, own: false, ...o,
});

describe('CRP visit order', () => {
  it('cash mismatches come first, then overdue, then healthy groups', () => {
    const list = sortForVisits(
      [g({ id: 1, name: 'Healthy' }), g({ id: 2, name: 'Overdue', overdueMembers: 2 }), g({ id: 3, name: 'Cash', cashMismatches: 1 })],
      today,
    );
    expect(list.map((x) => x.name)).toEqual(['Cash', 'Overdue', 'Healthy']);
  });
  it('a group that has not met for weeks outranks a healthy one', () => {
    const list = sortForVisits([g({ id: 1, name: 'Fine' }), g({ id: 2, name: 'Silent', lastMeeting: '2026-10-01' })], today);
    expect(list[0].name).toBe('Silent');
  });
  it('reasons in plain words', () => {
    expect(visitReasons(g({}), today)).toEqual([]);
    const r = visitReasons(g({ cashMismatches: 2, overdueMembers: 1, lastMeeting: null, grade: 'C' }), today);
    expect(r.map((x) => x.en)).toEqual(['Cash did not match in 2 meetings', '1 member behind on instalments', 'No meeting yet', 'Low score (grade C)']);
  });
  it('daysSince', () => {
    expect(daysSince('2026-12-02', today)).toBe(10);
    expect(daysSince(null, today)).toBeNull();
    expect(daysSince('garbage', today)).toBeNull();
  });
});

describe('score helpers', () => {
  it('bar tones', () => {
    expect(partTone(20, 20)).toBe('ok');
    expect(partTone(12, 20)).toBe('mid');
    expect(partTone(4, 20)).toBe('low');
    expect(partTone(0, 0)).toBe('low');
  });
  it('spoken summary', () => {
    const s: Score = { total: 72, grade: 'B', parts: [], fix: { hi: '3 सदस्यों ने दो बार बचत नहीं की।', en: '3 members missed savings twice.' }, meetingsCounted: 12 };
    expect(scoreSpeech(s, 'hi')).toContain('100 में से 72');
    expect(scoreSpeech(s, 'en')).toBe('Your group scores 72 out of 100. Grade B: Almost ready. 3 members missed savings twice.');
  });
});

describe('read-back highlight', () => {
  const t = 'सुनीता जी, बचत 100 रुपये';
  it('word index from a boundary char index', () => {
    expect(wordIndexAt(t, 0)).toBe(0);
    expect(wordIndexAt(t, t.indexOf('बचत'))).toBe(2);
    expect(wordIndexAt(t, t.indexOf('100'))).toBe(3);
    expect(wordIndexAt(t, t.indexOf('100') + 1)).toBe(3);
  });
  it('splitWords keeps the text intact', () => {
    expect(splitWords(t).join('')).toBe(t);
    expect(splitWords(t)).toHaveLength(5);
    expect(splitWords('')).toEqual([]);
  });
});

describe('share and count-up', () => {
  it('whatsapp link encodes message and url', () => {
    expect(whatsappUrl('सुनीता की पासबुक', 'https://x.y/p/abc')).toBe(`https://wa.me/?text=${encodeURIComponent('सुनीता की पासबुक\nhttps://x.y/p/abc')}`);
  });
  it('count-up ends exactly on the target and stays integer', () => {
    expect(countValue(2300, 2400, 0)).toBe(2300);
    expect(countValue(2300, 2400, 1)).toBe(2400);
    expect(countValue(2300, 2400, 2)).toBe(2400);
    const mid = countValue(2300, 2400, 0.5);
    expect(Number.isInteger(mid)).toBe(true);
    expect(mid).toBeGreaterThan(2350);
  });
});
