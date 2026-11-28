import { handle, meetingId, readBody, type IdParams } from '@/lib/api';
import { closeMeeting } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Close and lock the meeting; update balances. Body: { force?: true } to close with pending members. */
export async function POST(req: Request, ctx: IdParams) {
  const body = await readBody(req);
  return handle(async (db) => closeMeeting(db, await meetingId(ctx), { force: body.force === true }));
}
