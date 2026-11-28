import { handle, meetingId, readBody, type IdParams } from '@/lib/api';
import { submitCash } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Cash in hand. Body: { text } (spoken or typed words) or { amount }. */
export async function POST(req: Request, ctx: IdParams) {
  const body = await readBody(req);
  return handle(async (db) =>
    submitCash(db, await meetingId(ctx), {
      text: typeof body.text === 'string' ? body.text : undefined,
      amount: typeof body.amount === 'number' ? body.amount : undefined,
    }),
  );
}
