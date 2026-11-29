import { handle, ownMeetingId, type IdParams } from '@/lib/api';
import { meetingState } from '@/lib/service';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: IdParams) {
  return handle(async (db, gid) => meetingState(db, await ownMeetingId(db, gid, ctx)));
}
