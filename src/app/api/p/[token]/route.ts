import { handlePublic } from '@/lib/api';
import { getDb, getRealDb } from '@/lib/db';
import { passbookByToken } from '@/lib/share';

export const dynamic = 'force-dynamic';

/** Public, read-only passbook behind a signed share link. 404 for a bad link, 410 when it has expired. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  return handlePublic(() => passbookByToken((real) => (real ? getRealDb() : getDb()), token));
}
