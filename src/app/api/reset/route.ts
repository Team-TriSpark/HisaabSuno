import { handle } from '@/lib/api';
import { resetDemoData, homeOverview } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Reset demo: wipe all data and load the demo group again. */
export async function POST() {
  return handle((db) => {
    resetDemoData(db);
    return homeOverview(db);
  });
}
