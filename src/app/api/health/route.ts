import { getDb, storeKind } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Health check for the host and the uptime monitor (the ping every 10 minutes also keeps a free host awake).
 * Not behind the sandbox proxy, so pings never create demo groups. Says which store is in use, never its URL or key.
 */
export async function GET() {
  try {
    getDb().prepare('SELECT 1').get();
    return Response.json({ ok: true, store: storeKind() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
