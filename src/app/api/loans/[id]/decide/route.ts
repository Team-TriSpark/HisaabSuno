import { handle, meetingId, readBody, type IdParams } from '@/lib/api';
import { decideLoan } from '@/lib/loans';

export const dynamic = 'force-dynamic';

/**
 * The group's vote on a loan request. Body: { decision: 'approve' | 'reject', meetingId }.
 * Approve pays the loan out in that open meeting (expected cash goes down by the amount) and returns the schedule.
 * Optional on approve: weeks, ratePctMonth.
 */
export async function POST(req: Request, ctx: IdParams) {
  const body = await readBody(req);
  return handle(async (db, gid) =>
    decideLoan(db, gid, await meetingId(ctx), {
      decision: body.decision as 'approve' | 'reject',
      meetingId: typeof body.meetingId === 'number' ? body.meetingId : undefined,
      weeks: typeof body.weeks === 'number' ? body.weeks : undefined,
      ratePctMonth: typeof body.ratePctMonth === 'number' ? body.ratePctMonth : undefined,
    }),
  );
}
