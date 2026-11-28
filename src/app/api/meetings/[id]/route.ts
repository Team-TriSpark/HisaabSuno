import { handle, meetingId, type IdParams } from '@/lib/api';
import { meetingState } from '@/lib/service';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: IdParams) {
  return handle(async (db) => meetingState(db, await meetingId(ctx)));
}
