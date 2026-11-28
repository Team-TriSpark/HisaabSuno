import { handle, meetingId, type IdParams } from '@/lib/api';
import { summary } from '@/lib/service';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: IdParams) {
  return handle(async (db) => summary(db, await meetingId(ctx)));
}
