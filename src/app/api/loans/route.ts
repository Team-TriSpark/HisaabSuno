import { handle } from '@/lib/api';
import { listLoans } from '@/lib/loans';

export const dynamic = 'force-dynamic';

/** Every loan of this group, newest first: requests waiting for the vote, running loans and closed ones. */
export async function GET() {
  return handle((db, gid) => ({ loans: listLoans(db, gid) }));
}
