import { handleFile, ownMeetingId, type IdParams } from '@/lib/api';
import { meetingExport, parseFormat } from '@/lib/export';

export const dynamic = 'force-dynamic';

/** One meeting's member ledger as a download. ?format=csv (default) or json. */
export async function GET(req: Request, ctx: IdParams) {
  return handleFile(async (db, gid) => {
    const format = parseFormat(new URL(req.url).searchParams.get('format'));
    return meetingExport(db, await ownMeetingId(db, gid, ctx), format);
  });
}
