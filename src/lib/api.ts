import { getDb, type DB } from './db';
import { currentGroupId } from './sandbox';
import { SANDBOX_COOKIE } from './sandbox-token';
import { assertMeetingInGroup, ServiceError } from './service';

export interface FileOut {
  body: string;
  contentType: string;
  filename: string;
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Run a use case against the process database for this browser's group; map ServiceError to an HTTP status. */
export async function handle(fn: (db: DB, groupId: number) => unknown | Promise<unknown>, okStatus = 200): Promise<Response> {
  try {
    const db = getDb();
    return json(await fn(db, await currentGroupId(db)), okStatus);
  } catch (e) {
    if (e instanceof ServiceError) return json({ error: e.message, ...(e.extra ?? {}) }, e.status);
    console.error(e);
    return json({ error: 'internal error' }, 500);
  }
}

/** Like handle(), for routes that switch this browser to another group: fn returns { body, token } (no demo copy is made). */
export async function handleWithCookie(
  req: Request,
  fn: (db: DB) => { body: unknown; token: string },
  okStatus = 200,
): Promise<Response> {
  try {
    const db = getDb();
    const { body, token } = fn(db);
    const res = json(body, okStatus);
    const https = req.headers.get('x-forwarded-proto') === 'https' || new URL(req.url).protocol === 'https:';
    res.headers.append('Set-Cookie', `${SANDBOX_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${90 * 24 * 60 * 60}${https ? '; Secure' : ''}`);
    return res;
  } catch (e) {
    if (e instanceof ServiceError) return json({ error: e.message, ...(e.extra ?? {}) }, e.status);
    console.error(e);
    return json({ error: 'internal error' }, 500);
  }
}

/** A file download (CSV or JSON export) for this browser's group; errors map like handle(). */
export async function handleFile(fn: (db: DB, groupId: number) => Promise<FileOut> | FileOut): Promise<Response> {
  try {
    const db = getDb();
    const out = await fn(db, await currentGroupId(db));
    return new Response(out.body, {
      headers: {
        'Content-Type': out.contentType,
        'Content-Disposition': `attachment; filename="${out.filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    if (e instanceof ServiceError) return json({ error: e.message, ...(e.extra ?? {}) }, e.status);
    console.error(e);
    return json({ error: 'internal error' }, 500);
  }
}

/** A route that is not tied to a browser's group (public share link, health). Errors map like handle(). */
export async function handlePublic(fn: (db: DB) => unknown | Promise<unknown>): Promise<Response> {
  try {
    return json(await fn(getDb()));
  } catch (e) {
    if (e instanceof ServiceError) return json({ error: e.message, ...(e.extra ?? {}) }, e.status);
    console.error(e);
    return json({ error: 'internal error' }, 500);
  }
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export type IdParams = { params: Promise<{ id: string }> };

export async function meetingId(ctx: IdParams): Promise<number> {
  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new ServiceError(400, 'bad id');
  return n;
}

/** The meeting id from the URL, checked against this browser's group (404 otherwise). */
export async function ownMeetingId(db: DB, groupId: number, ctx: IdParams): Promise<number> {
  const id = await meetingId(ctx);
  assertMeetingInGroup(db, id, groupId);
  return id;
}
