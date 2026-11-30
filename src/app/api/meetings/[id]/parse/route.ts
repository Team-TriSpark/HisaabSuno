import { handle, ownMeetingId, readBody, type IdParams } from '@/lib/api';
import { previewEntry } from '@/lib/service';
import type { EntryFields } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Parse preview. Body: { memberId, text?, base?, fields? }.
 * The parser runs on the server so the exact code under test is the code that serves the UI.
 */
export async function POST(req: Request, ctx: IdParams) {
  const body = await readBody(req);
  return handle(async (db, gid) =>
    previewEntry(db, await ownMeetingId(db, gid, ctx), {
      memberId: Number(body.memberId),
      text: typeof body.text === 'string' ? body.text : undefined,
      base: body.base as Partial<EntryFields> | undefined,
      fields: body.fields as Partial<EntryFields> | undefined,
      uiLang: body.uiLang === 'en' ? 'en' : 'hi',
    }),
  );
}
