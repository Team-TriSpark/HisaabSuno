import { handleFile, ownMeetingId, type IdParams } from '@/lib/api';
import { meetingExport, parseFormat, safeName, toCsv } from '@/lib/export';
import { LOKOS_HEADER, lokosRows, lokosSheet } from '@/lib/lokos';

export const dynamic = 'force-dynamic';

/** One meeting's member ledger as a download. ?format=csv (default), json, or lokos (the LokOS handoff sheet as CSV). */
export async function GET(req: Request, ctx: IdParams) {
  return handleFile(async (db, gid) => {
    const want = new URL(req.url).searchParams.get('format');
    const id = await ownMeetingId(db, gid, ctx);
    if (want === 'lokos') {
      const s = lokosSheet(db, id);
      return { contentType: 'text/csv; charset=utf-8', filename: `${safeName(s.group.name)}-${s.meeting.date}-lokos.csv`, body: toCsv(LOKOS_HEADER, lokosRows(s)) };
    }
    return meetingExport(db, id, parseFormat(want));
  });
}
