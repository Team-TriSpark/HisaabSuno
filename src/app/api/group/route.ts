import { handle } from '@/lib/api';
import { homeOverview } from '@/lib/service';

export const dynamic = 'force-dynamic';

/** Group, members, totals, open meeting and past meetings. Real groups also carry their join code. */
export async function GET() {
  return handle((db, gid) => {
    const overview = homeOverview(db, gid);
    // demo copies have no code; the PIN hash never leaves the server
    const row = db.prepare('SELECT code FROM groups WHERE id = ?').get(gid) as { code: string | null } | undefined;
    return { ...overview, group: { ...overview.group, code: row?.code ?? undefined } };
  });
}
