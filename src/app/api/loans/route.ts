import { handle } from '@/lib/api';
import { withBriefs } from '@/lib/loanbrief';
import { listLoans } from '@/lib/loans';

export const dynamic = 'force-dynamic';

/**
 * Every loan of this group, newest first: requests waiting for the vote, running loans and closed ones.
 * Each request carries `brief`, the facts read to the group before it votes (src/lib/loanbrief.ts).
 */
export async function GET() {
  return handle((db, gid) => ({ loans: withBriefs(db, gid, listLoans(db, gid)) }));
}
