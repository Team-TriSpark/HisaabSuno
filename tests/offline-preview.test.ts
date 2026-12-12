/**
 * The browser-side preview (used when the parse API is unreachable) must say exactly what the server says.
 * Same phrases through previewEntry (server, real DB) and previewLocal (browser, roster in memory).
 */
import { describe, expect, it } from 'vitest';
import { openDb, seedDemo } from '@/lib/db';
import { meetingState, previewEntry, saveEntry, startMeeting } from '@/lib/service';
import { previewLocal, LocalPreviewError } from '@/lib/offline/preview';

const db = openDb(':memory:');
const gid = seedDemo(db);
const { meeting } = startMeeting(db, '2026-12-12', gid);
const state = () => {
  const s = meetingState(db, meeting.id);
  return { group: s.group, members: s.members, entries: s.entries };
};
const ids = state().members.map((m) => m.id);
const [sunita, , rekha, , , rani] = ids;

const PHRASES: Array<[number, string]> = [
  [sunita, '100 बचत 500 किस्त'],
  [sunita, 'सौ बचत पाँच सौ किस्त'],
  [sunita, 'bachat 100 kisht 500'],
  [sunita, '500'],
  [sunita, 'सुनीता 100 बचत'],
  [sunita, 'sun 100 bachat'],
  [sunita, 'रेखा 100 बचत 1000 किस्त'],
  [sunita, 'absent'],
  [sunita, 'हाँ'],
  [sunita, 'नहीं'],
  [sunita, 'नहीं, किस्त 400'],
  [sunita, 'agla'],
  [sunita, 'kuch bhi'],
  [rani, '100 बचत 300 किस्त'],
  [rekha, '100 बचत 2000 लोन चाहिए'],
  [rekha, '100 बचत 60000 किस्त'],
  [sunita, '100 savings 500 instalment'],
  [sunita, '1.5 हज़ार बचत'],
  [sunita, ''],
];

describe('previewLocal matches the server previewEntry', () => {
  for (const [memberId, text] of PHRASES) {
    for (const uiLang of ['hi', 'en'] as const) {
      it(`${uiLang}: "${text}"`, () => {
        const server = previewEntry(db, meeting.id, { memberId, text, uiLang });
        const local = previewLocal(state(), { memberId, text, uiLang });
        expect(local).toEqual(server);
      });
    }
  }

  it('explicit fields (keypad / choice) agree', () => {
    const input = { memberId: sunita, fields: { savings: 100, instalment: 500 } };
    expect(previewLocal(state(), input)).toEqual(previewEntry(db, meeting.id, input));
  });

  it('a correction merged onto a draft agrees', () => {
    const input = { memberId: sunita, text: 'नहीं किस्त 400', base: { savings: 100, instalment: 500 } };
    expect(previewLocal(state(), input)).toEqual(previewEntry(db, meeting.id, input));
  });

  it('already-entered warning agrees after a save', () => {
    saveEntry(db, meeting.id, { memberId: sunita, fields: { savings: 100, instalment: 500 } });
    const input = { memberId: sunita, text: '100 बचत 500 किस्त' };
    const local = previewLocal(state(), input);
    expect(local).toEqual(previewEntry(db, meeting.id, input));
    expect(local.warnings.some((w) => w.code === 'already_entered')).toBe(true);
  });

  it('unknown member is refused like the server', () => {
    expect(() => previewLocal(state(), { memberId: 99999, text: '100 बचत' })).toThrow(LocalPreviewError);
  });
});
