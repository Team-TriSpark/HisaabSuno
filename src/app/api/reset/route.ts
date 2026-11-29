import { handle } from '@/lib/api';
import { resetDemoData, homeOverview } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Reset demo: this browser's copy of the demo group goes back to the demo data. Other browsers are untouched. */
export async function POST() {
  return handle((db, gid) => {
    resetDemoData(db, gid);
    return homeOverview(db, gid);
  });
}
