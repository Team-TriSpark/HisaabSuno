import { handle } from '@/lib/api';
import { groupScore } from '@/lib/groupscore';

export const dynamic = 'force-dynamic';

/** Bank-ready score: five Panchsutra measures out of 20, total, grade, and the one thing to fix. */
export async function GET() {
  return handle((db, gid) => groupScore(db, gid));
}
