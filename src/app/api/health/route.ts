import { getDb, storeKind } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Health check for the host and the uptime monitor (the ping every 10 minutes also keeps a free host awake).
 * Not behind the sandbox proxy, so pings never create demo groups. Says which store is in use and which voice keys
 * are set (true/false only), never a URL or a key. dbMs is how long one query took.
 */
export async function GET() {
  const voice = { sarvam: !!(process.env.SARVAM_API_KEY || process.env.SARVAM_API_KEYS), wispr: !!process.env.WISPR_API_KEY };
  try {
    const t0 = performance.now();
    getDb().prepare('SELECT 1').get();
    const dbMs = Math.round((performance.now() - t0) * 10) / 10;
    return Response.json({ ok: true, store: storeKind(), voice, dbMs }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ ok: false, voice }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
