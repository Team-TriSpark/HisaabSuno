import { handleWithCookie, readBody } from '@/lib/api';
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
