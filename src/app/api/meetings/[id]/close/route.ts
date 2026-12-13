import { handle, ownMeetingId, readBody, type IdParams } from '@/lib/api';
import { closeMeeting } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Close and lock the meeting; update balances. Body: { force?: true, checkerPin? }: force closes with pending members; checkerPin is the president's or treasurer's
 * PIN, required when the group has one (403 when wrong, 429 after 5 wrong tries). */
export async function POST(req: Request, ctx: IdParams) {
  const body = await readBody(req);
  return handle(async (db, gid) => closeMeeting(db, await ownMeetingId(db, gid, ctx), { force: body.force === true, checkerPin: body.checkerPin }));
}
