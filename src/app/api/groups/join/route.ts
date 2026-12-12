import { handleWithCookie, json, readBody, realCookie } from '@/lib/api';
import { joinGroup } from '@/lib/groups';

export const dynamic = 'force-dynamic';

/**
 * Open a real group on another device. Body: { code, pin }. Sets the group cookie. Wrong code and wrong PIN both
 * give 401; 5 wrong tries lock the code for 10 minutes (429).
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  return handleWithCookie(req, (db) => {
    const { groupId, token, name } = joinGroup(db, body.code, body.pin);
    return { body: { groupId, name }, token };
  });
}

/** Leave the real group on this browser (back to its demo copy). The group itself is untouched. */
export async function DELETE(req: Request) {
  const res = json({ ok: true });
  res.headers.append('Set-Cookie', realCookie(req, '', 0));
  return res;
}
