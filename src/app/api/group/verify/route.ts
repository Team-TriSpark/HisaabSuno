import { handle } from '@/lib/api';
import { verifyChain } from '@/lib/chain';

export const dynamic = 'force-dynamic';

/** Re-compute the group's hash chain and check the live tables against it. { ok, entries, firstBreak? } */
export async function GET() {
  return handle((db, gid) => verifyChain(db, gid));
}
