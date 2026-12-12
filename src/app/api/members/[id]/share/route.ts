import { handle, meetingId, type IdParams } from '@/lib/api';
import { assertMemberInGroup } from '@/lib/service';
import { makeShareToken } from '@/lib/share';

export const dynamic = 'force-dynamic';

/** A signed link to this member's read-only passbook, valid for 30 days: { url, expiresAt }. */
export async function GET(req: Request, ctx: IdParams) {
  return handle(async (db, gid, scope) => {
    const id = await meetingId(ctx);
    assertMemberInGroup(db, id, gid);
    const { token, expiresAt } = makeShareToken(id, Date.now(), scope.real);
    const u = new URL(req.url);
    const host = req.headers.get('x-forwarded-host') ?? u.host;
    const proto = req.headers.get('x-forwarded-proto') ?? u.protocol.replace(':', '');
    return { url: `${proto}://${host}/p/${token}`, expiresAt: new Date(expiresAt).toISOString() };
  });
}
