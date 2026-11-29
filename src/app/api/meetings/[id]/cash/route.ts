import { handle, ownMeetingId, readBody, type IdParams } from '@/lib/api';
import { submitCash } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Cash in hand. Body: { text } (spoken or typed words) or { amount }. */
export async function POST(req: Request, ctx: IdParams) {
  const body = await readBody(req);
  return handle(async (db, gid) =>
    submitCash(db, await ownMeetingId(db, gid, ctx), {
      text: typeof body.text === 'string' ? body.text : undefined,
      amount: typeof body.amount === 'number' ? body.amount : undefined,
    }),
  );
}
