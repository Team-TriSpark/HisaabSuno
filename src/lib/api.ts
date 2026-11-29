import { getDb, type DB } from './db';
import { currentGroupId } from './sandbox';
import { assertMeetingInGroup, ServiceError } from './service';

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
