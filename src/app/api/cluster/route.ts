import { handle } from '@/lib/api';
import { getDb } from '@/lib/db';
import { clusterView } from '@/lib/groupscore';

export const dynamic = 'force-dynamic';

/** Read-only list for a CRP: this browser's own group and the shared cluster groups, most in need of a visit first. */
export async function GET() {
  return handle((db, gid) => ({ groups: clusterView(db, gid, undefined, getDb()) }));
}
