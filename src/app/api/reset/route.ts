import { handle } from '@/lib/api';
import { ServiceError } from '@/lib/errors';
import { resetDemoData, homeOverview } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Reset demo: this browser's copy of the demo group goes back to the demo data. Other browsers are untouched. */
export async function POST() {
  return handle((db, gid, scope) => {
    // a real group's book is never wiped: only demo copies reset
    if (scope.real) throw new ServiceError(403, 'a real group cannot be reset');
    resetDemoData(db, gid);
    return homeOverview(db, gid);
  });
}
