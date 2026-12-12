import { handleFile } from '@/lib/api';
import { groupExport, parseFormat } from '@/lib/export';

export const dynamic = 'force-dynamic';

/** All members, balances and loans as a download. ?format=csv (default) or json. */
export async function GET(req: Request) {
  return handleFile((db, gid) => groupExport(db, gid, parseFormat(new URL(req.url).searchParams.get('format'))));
}
