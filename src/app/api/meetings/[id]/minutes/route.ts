import { handle, ownMeetingId, type IdParams } from '@/lib/api';
import { meetingMinutes } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Meeting minutes: ?lang=hi|en (default hi). Returns { text, lines, speech }. */
export async function GET(req: Request, ctx: IdParams) {
  const lang = new URL(req.url).searchParams.get('lang') === 'en' ? 'en' : 'hi';
  return handle(async (db, gid) => meetingMinutes(db, await ownMeetingId(db, gid, ctx), lang));
}
