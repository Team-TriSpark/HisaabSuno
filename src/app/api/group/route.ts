import { handle } from '@/lib/api';
import { homeOverview } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Group, members, totals, open meeting and past meetings. */
export async function GET() {
  return handle((db, gid) => homeOverview(db, gid));
}
