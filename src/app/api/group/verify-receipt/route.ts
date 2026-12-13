import { handle, readBody } from '@/lib/api';
import { verifyReceipt } from '@/lib/receipt-verify';
import { assertMeetingInGroup, assertMemberInGroup } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Check a receipt number: { memberId, meetingId, code } -> { ok, reason, entry? }. Scoped to the caller's group. */
export async function POST(req: Request) {
  const body = await readBody(req);
  return handle((db, gid) => {
    const memberId = Number(body.memberId);
    const meetingId = Number(body.meetingId);
    assertMemberInGroup(db, memberId, gid);
    assertMeetingInGroup(db, meetingId, gid);
    return verifyReceipt(db, gid, memberId, meetingId, body.code);
  });
}
