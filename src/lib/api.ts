import { getDb, getRealDb, type DB } from './db';
import { currentScope, type Scope } from './sandbox';
import { REAL_COOKIE } from './sandbox-token';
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
export async function handle(fn: (db: DB, groupId: number, scope: Scope) => unknown | Promise<unknown>, okStatus = 200): Promise<Response> {
  try {
    const scope = await currentScope();
    return json(await fn(scope.db, scope.groupId, scope), okStatus);
  } catch (e) {
    if (e instanceof ServiceError) return json({ error: e.message, ...(e.extra ?? {}) }, e.status);
    console.error(e);
    return json({ error: 'internal error' }, 500);
  }
}

/**
 * Like handle(), for routes that switch this browser to a real group (create, join): fn runs on the real store and
 * returns { body, token }; the token goes in the hs_rg cookie. The demo copy (hs_sb) is kept for when the browser leaves.
 */
export async function handleWithCookie(
  req: Request,
  fn: (db: DB) => { body: unknown; token: string },
  okStatus = 200,
): Promise<Response> {
  try {
    const { body, token } = fn(getRealDb());
    const res = json(body, okStatus);
    res.headers.append('Set-Cookie', realCookie(req, token, 90 * 24 * 60 * 60));
    return res;
  } catch (e) {
    if (e instanceof ServiceError) return json({ error: e.message, ...(e.extra ?? {}) }, e.status);
    console.error(e);
    return json({ error: 'internal error' }, 500);
  }
}

/** The Set-Cookie value for the real-group cookie (maxAge 0 clears it). */
export function realCookie(req: Request, token: string, maxAge: number): string {
  const https = req.headers.get('x-forwarded-proto') === 'https' || new URL(req.url).protocol === 'https:';
  return `${REAL_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? '; Secure' : ''}`;
}

/** A file download (CSV or JSON export) for this browser's group; errors map like handle(). */
export async function handleFile(fn: (db: DB, groupId: number) => Promise<FileOut> | FileOut): Promise<Response> {
  try {
    const { db, groupId } = await currentScope();
    const out = await fn(db, groupId);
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

/** A route that is not tied to a browser's group (public share link). fn gets the local store. Errors map like handle(). */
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
