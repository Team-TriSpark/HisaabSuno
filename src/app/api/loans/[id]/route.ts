import { handle, meetingId, type IdParams } from '@/lib/api';
import { getLoan } from '@/lib/loans';

export const dynamic = 'force-dynamic';

/** One loan with its instalment schedule and the payments made. (meetingId() only parses and checks the id.) */
export async function GET(_req: Request, ctx: IdParams) {
  return handle(async (db, gid) => getLoan(db, gid, await meetingId(ctx)));
}
