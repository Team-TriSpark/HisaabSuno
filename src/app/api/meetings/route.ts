import { handle } from '@/lib/api';
import { startMeeting } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Start a meeting (or return the one already open). */
export async function POST() {
  return handle((db, gid) => startMeeting(db, undefined, gid), 201);
}
