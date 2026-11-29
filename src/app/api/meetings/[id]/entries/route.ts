import { handle, ownMeetingId, readBody, type IdParams } from '@/lib/api';
import { entryHistory, saveEntry, type HistoryItem } from '@/lib/service';
import type { EntryFields } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Save one confirmed entry (with its correction history). Body: { memberId, fields, history? }. */
export async function POST(req: Request, ctx: IdParams) {
  const body = await readBody(req);
  return handle(
    async (db, gid) =>
      saveEntry(db, await ownMeetingId(db, gid, ctx), {
        memberId: Number(body.memberId),
        fields: (body.fields ?? {}) as Partial<EntryFields>,
        history: Array.isArray(body.history) ? (body.history as HistoryItem[]) : [],
      }),
    201,
  );
}

/** Correction history of one member in this meeting: ?memberId=3 */
export async function GET(req: Request, ctx: IdParams) {
  const memberId = Number(new URL(req.url).searchParams.get('memberId'));
  return handle(async (db, gid) => entryHistory(db, await ownMeetingId(db, gid, ctx), memberId));
}
