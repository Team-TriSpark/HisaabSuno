import { handle, readBody } from '@/lib/api';
import { addMember } from '@/lib/groups';

export const dynamic = 'force-dynamic';

/** Add a member to this group (by voice or form). Body: { nameHi, nameEn?, lang?, savings?, loanLeft? }. */
export async function POST(req: Request) {
  const body = await readBody(req);
  return handle((db, gid) => ({ member: addMember(db, gid, body) }), 201);
}
