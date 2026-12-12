/**
 * Passbook share link. A token is  base64url("<memberId>.<expiryEpochSeconds>") + "." + base64url(HMAC-SHA256(secret,
 * "<memberId>.<expiry>")). It cannot be guessed or edited (any change breaks the HMAC), shows one member's
 * passbook read-only, and expires after 30 days. The secret is SHARE_SECRET; when unset a random one is made per
 * process, so links stop working after a restart (say so in .env.example).
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { DB } from './db';
import { ServiceError } from './errors';
import { passbook } from './service';

export const SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const g = globalThis as unknown as { __hisaabShareSecret?: string };

function secret(): string {
  const env = process.env.SHARE_SECRET;
  if (env && env.length >= 8) return env;
  return (g.__hisaabShareSecret ??= randomBytes(32).toString('hex'));
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const sign = (body: string) => createHmac('sha256', secret()).update(body).digest();

export function makeShareToken(memberId: number, now = Date.now()): { token: string; expiresAt: number } {
  const expiresAt = Math.floor((now + SHARE_TTL_MS) / 1000);
  const body = `${memberId}.${expiresAt}`;
  return { token: `${b64(body)}.${b64(sign(body))}`, expiresAt: expiresAt * 1000 };
}

/** The member id inside a valid, unexpired token. Throws ServiceError(404 bad link, 410 expired). */
export function readShareToken(token: string, now = Date.now()): { memberId: number; expiresAt: number } {
  const bad = new ServiceError(404, 'this link is not valid');
  if (typeof token !== 'string' || token.length > 200) throw bad;
  const [bodyB64, sigB64, extra] = token.split('.');
  if (!bodyB64 || !sigB64 || extra !== undefined) throw bad;
  const body = Buffer.from(bodyB64, 'base64url').toString('utf8');
  const want = sign(body);
  const got = Buffer.from(sigB64, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw bad;
  const m = /^(\d{1,12})\.(\d{1,12})$/.exec(body);
  if (!m) throw bad;
  const expiresAt = Number(m[2]) * 1000;
  if (expiresAt < now) throw new ServiceError(410, 'this link has expired; ask for a new one');
  return { memberId: Number(m[1]), expiresAt };
}

/** What the public page shows: one member's passbook, nothing else. */
export function passbookByToken(db: DB, token: string, now = Date.now()) {
  const { memberId, expiresAt } = readShareToken(token, now);
  const owner = db
    .prepare('SELECT g.name AS name, g.kind AS kind FROM members m JOIN groups g ON g.id = m.group_id WHERE m.id = ?')
    .get(memberId) as { name: string; kind: string } | undefined;
  // a link only exists for a member of a group someone opened; the shared cluster groups never share
  if (!owner || owner.kind === 'cluster') throw new ServiceError(404, 'this link is not valid');
  const { member, history } = passbook(db, memberId);
  return {
    group: { name: owner.name },
    member: { nameHi: member.nameHi, nameEn: member.nameEn, nameLocal: member.nameLocal ?? null, lang: member.lang, savings: member.savings, loanLeft: member.loanLeft },
    history: history.slice(0, 12).map((h) => ({
      date: h.date, savings: h.savings, instalment: h.instalment, interest: h.interest, fine: h.fine, absent: h.absent,
      savingsAfter: h.savingsAfter, loanAfter: h.loanAfter,
    })),
    expiresAt: new Date(expiresAt).toISOString(),
  };
}
