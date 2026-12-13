#!/usr/bin/env node
/**
 * Smoke test against a running app: a full meeting through the same API the screen uses, plus the checks that
 * matter on the live link (health, pages, per-browser isolation, "key not set"), and the Round 3 features:
 * loans (A2), score (A3), exports (A4), tamper-evident book (A5), real groups with a PIN (A6), the CRP cluster (A7),
 * idempotent saves (A8), passbook share links (A9) and the health fields (A10).
 *
 *   node scripts/smoke.mjs http://localhost:3000
 *   node scripts/smoke.mjs https://<app>.onrender.com
 *
 * Exits 1 when any check fails. SMOKE_SKIP_CREATE=1 skips the step that creates a real group. Uses its own sandbox cookies, so it never touches a judge's demo group.
 */
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failures++;
  return cond;
};

/** One browser: keeps its own cookies by name (hs_sb names its demo copy, hs_rg the real group it opened). */
function browser() {
  const jar = new Map();
  return async function call(path, { method = 'GET', body, raw = false } = {}) {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(base + path, {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const sets = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
    let got = '';
    for (const set of sets) {
      const [pair, ...attrs] = set.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1).trim();
      if (!value || attrs.some((a) => /^\s*max-age=0\s*$/i.test(a))) jar.delete(name);
      else jar.set(name, value);
      got = pair;
    }
    const type = res.headers.get('content-type') || '';
    const data = raw ? await res.text() : type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data, cookie: got, headers: res.headers };
  };
}

const t0 = Date.now();
const health = await fetch(base + '/api/health').then(async (r) => ({ status: r.status, data: await r.json() }));
ok('health', health.status === 200 && health.data.ok === true, `store=${health.data.store} (${Date.now() - t0} ms)`);
ok(
  'A10 health: voice flags are booleans, dbMs is a number, no key is shown',
  typeof health.data.voice?.sarvam === 'boolean' && typeof health.data.voice?.wispr === 'boolean' && typeof health.data.dbMs === 'number' && !JSON.stringify(health.data).match(/key|secret|token/i),
  JSON.stringify({ voice: health.data.voice, dbMs: health.data.dbMs }),
);

const a = browser();
const home = await a('/');
ok('home page', home.status === 200 && String(home.data).includes('Jai Maa Durga'), `cookie set: ${Boolean(home.cookie)}`);
ok('fresh copy: reset this browser', (await a('/api/reset', { method: 'POST' })).status === 200);

// A1: the demo starts with twelve closed past meetings and a sealed book
const g0 = await a('/api/group');
ok('A1 demo has 9 members and 12 past meetings', g0.data.members?.length === 9 && g0.data.pastMeetings?.length === 12, `${g0.data.members?.length} members, ${g0.data.pastMeetings?.length} meetings`);
{
  const v = await a('/api/group/verify');
  ok('A5 the seeded book verifies', v.status === 200 && v.data.ok === true && v.data.entries > 100, `${v.data.entries} records`);
}

const start = await a('/api/meetings', { method: 'POST' });
ok('start meeting', start.status === 201);
const mid = start.data.meeting.id;
const state = await a(`/api/meetings/${mid}`);
const members = state.data.members;
ok('roster of 9', members.length === 9);

// one phrase per member: savings and instalments, an absence, a fine, interest, a loan request
const phrases = [
  'सौ बचत पांच सौ किस्त',
  'sau bachat',
  'Rekha aaj nahi aayi',
  'सौ बचत',
  'सौ बचत पांच सौ किस्त पचास फाइन',
  'sau bachat',
  'सौ बचत पांच सौ किस्त ब्याज पैंतीस',
  'Geeta sau bachat',
  'सौ बचत पांच सौ किस्त',
];
let saved = 0;
let firstClientId = '';
for (let i = 0; i < members.length; i++) {
  const m = members[i];
  const p = await a(`/api/meetings/${mid}/parse`, { method: 'POST', body: { memberId: m.id, text: phrases[i] } });
  if (!ok(`parse ${m.nameEn}`, p.status === 200 && p.data.fields && p.data.readback, p.data.readback?.text?.slice(0, 50) ?? JSON.stringify(p.data).slice(0, 80))) continue;
  const clientId = `smoke-${Date.now()}-${i}`;
  if (i === 0) firstClientId = clientId;
  const s = await a(`/api/meetings/${mid}/entries`, { method: 'POST', body: { memberId: m.id, fields: p.data.fields, clientId } });
  if (s.status === 201) saved++;
}
ok('all 9 entries saved', saved === 9);

// A8: a repeat of the first save (same clientId) changes nothing
{
  const before = await a('/api/group/verify');
  const rep = await a(`/api/meetings/${mid}/entries`, { method: 'POST', body: { memberId: members[0].id, fields: { savings: 1, instalment: 0 }, clientId: firstClientId } });
  const after = await a('/api/group/verify');
  const reg = await a(`/api/meetings/${mid}`);
  const row = reg.data.entries.find((e) => e.memberId === members[0].id);
  ok('A8 repeat with the same clientId is a no-op', rep.status === 201 && rep.data.duplicate === true && row.savings === 100 && after.data.entries === before.data.entries, `savings stays ${row?.savings}`);
}

const sum = await a(`/api/meetings/${mid}/summary`);
const expected = sum.data.expected;
ok('summary', sum.status === 200 && sum.data.pending.length === 0, `expected cash ₹${expected}`);
const cash = await a(`/api/meetings/${mid}/cash`, { method: 'POST', body: { amount: expected - 100 } });
ok('cash short by 100 detected', cash.status === 200 && cash.data.check?.difference === -100, cash.data.textEn);
ok('maker-checker: close without the checker PIN is refused (403)', (await a(`/api/meetings/${mid}/close`, { method: 'POST', body: {} })).status === 403);
ok('maker-checker: wrong checker PIN is refused (403)', (await a(`/api/meetings/${mid}/close`, { method: 'POST', body: { checkerPin: '1111' } })).status === 403);
{ const cl = await a(`/api/meetings/${mid}/close`, { method: 'POST', body: { checkerPin: '2468' } }); ok('close meeting', cl.status === 200, cl.status === 200 ? '' : `${cl.status} ${JSON.stringify(cl.data).slice(0, 200)}`); }
const reg = await a(`/meetings/${mid}/register`);
ok('register page', reg.status === 200);
ok('passbook page', (await a(`/members/${members[0].id}`)).status === 200);
ok('A5 book still verifies after a live meeting', (await a('/api/group/verify')).data.ok === true);

// A4: exports
{
  const csv = await a(`/api/meetings/${mid}/export?format=csv`, { raw: true });
  const lines = String(csv.data).trim().split(/\r?\n/);
  ok('A4 meeting CSV', csv.status === 200 && (csv.headers.get('content-type') || '').includes('text/csv') && lines.length === 10 && /Member name/.test(lines[0]), `${lines.length} lines`);
  const js = await a(`/api/meetings/${mid}/export?format=json`);
  ok('A4 meeting JSON', js.status === 200 && js.data.rows?.length === 9 && /^[0-9a-f]{64}$/.test(js.data.meeting?.hash ?? ''));
  const gx = await a('/api/group/export?format=csv', { raw: true });
  ok('A4 group CSV', gx.status === 200 && String(gx.data).trim().split(/\r?\n/).length === 10 && /Loan outstanding/.test(String(gx.data)));
  ok('A4 bad format is a 400, not a 500', (await a(`/api/meetings/${mid}/export?format=xml`)).status === 400);
}

// A3: score
{
  const sc = await a('/api/group/score');
  const d = sc.data;
  ok(
    'A3 score',
    sc.status === 200 && d.parts?.length === 5 && d.parts.every((p) => p.max === 20) && d.total === d.parts.reduce((s, p) => s + p.score, 0) && ['A', 'B', 'C'].includes(d.grade) && d.fix?.hi && d.fix?.en,
    `${d.total} grade ${d.grade}: ${d.fix?.en}`,
  );
}

// A2: loans. Sunaina asks for 3000 in a new meeting; the group approves; cash out and the schedule follow.
{
  const m2 = (await a('/api/meetings', { method: 'POST' })).data.meeting.id;
  const sunaina = members[1].id;
  const lakshmi = members[8].id;
  await a(`/api/meetings/${m2}/entries`, { method: 'POST', body: { memberId: sunaina, fields: { savings: 100, loanRequest: 3000 } } });
  await a(`/api/meetings/${m2}/entries`, { method: 'POST', body: { memberId: lakshmi, fields: { savings: 100, instalment: 500 } } });
  const before = (await a(`/api/meetings/${m2}/summary`)).data.expected;
  const list = await a('/api/loans');
  const req = list.data.loans.find((l) => l.status === 'requested' && l.memberId === sunaina);
  ok('A2 loan request listed as requested', Boolean(req) && req.amount === 3000 && req.weeks === 25 && req.ratePctMonth === 1, req ? `₹${req.amount}, ₹${req.weeklyInstalment}/week` : 'none');
  const dec = await a(`/api/loans/${req?.id}/decide`, { method: 'POST', body: { decision: 'approve', meetingId: m2 } });
  const sched = dec.data.schedule ?? [];
  ok('A2 approve: disbursed, schedule sums to the principal', dec.status === 200 && dec.data.loan?.status === 'disbursed' && sched.length === 25 && sched.reduce((s, r) => s + r.principal, 0) === 3000);
  const after = (await a(`/api/meetings/${m2}/summary`)).data;
  ok('A2 expected cash drops by the amount paid out', after.expected === before - 3000 && after.totals.disbursed === 3000, `${before} -> ${after.expected}`);
  const mem = (await a(`/api/meetings/${m2}`)).data.members.find((m) => m.id === sunaina);
  ok('A2 her loan left went up', mem.loanLeft === 3000, `loan left ${mem.loanLeft}`);
  ok('A2 deciding twice is a 409', (await a(`/api/loans/${req?.id}/decide`, { method: 'POST', body: { decision: 'reject', meetingId: m2 } })).status === 409);
  const one = await a(`/api/loans/${req?.id}`);
  ok('A2 loan detail has schedule and payments', one.status === 200 && one.data.schedule?.length === 25 && Array.isArray(one.data.payments));
  // leave the meeting closed with everyone entered (absent is a valid entry)
  for (const m of members) if (m.id !== sunaina && m.id !== lakshmi) await a(`/api/meetings/${m2}/entries`, { method: 'POST', body: { memberId: m.id, fields: { absent: true } } });
  const cl = await a(`/api/meetings/${m2}/close`, { method: 'POST', body: { checkerPin: '2468' } });
  ok('A2 meeting with a loan closes', cl.status === 200);
  ok('A5 book verifies after a loan was paid out', (await a('/api/group/verify')).data.ok === true);
}

// A6: a real group, joined from a second browser with the PIN; wrong PIN fails; add a member.
// It leaves one small real group on the server (there is no delete); set SMOKE_SKIP_CREATE=1 to skip on a live link.
if (process.env.SMOKE_SKIP_CREATE) {
  console.log('SKIP  A6 real groups (SMOKE_SKIP_CREATE is set)');
} else {
  const created = await a('/api/groups', {
    method: 'POST',
    body: { name: 'Smoke Test SHG', weeklySaving: 50, pin: '2468', members: [{ nameHi: 'पूजा शर्मा', nameEn: 'Pooja Sharma', savings: 500 }, { nameHi: 'ಲತಾ', nameEn: 'Latha', lang: 'kn' }] },
  });
  ok('A6 create group returns a 6-character code', created.status === 201 && /^[A-Z0-9]{6}$/.test(created.data.code ?? ''), created.data.code);
  const code = created.data.code;
  const b = browser();
  const wrong = await b('/api/groups/join', { method: 'POST', body: { code, pin: '0000' } });
  ok('A6 wrong PIN is refused', wrong.status === 401);
  const right = await b('/api/groups/join', { method: 'POST', body: { code, pin: '2468' } });
  ok('A6 right PIN joins', right.status === 200 && right.data.groupId === created.data.groupId && Boolean(right.cookie));
  const grp = await b('/api/group');
  ok('A6 the second device sees the group', grp.data.group?.name === 'Smoke Test SHG' && grp.data.members?.length === 2);
  const add = await b('/api/members', { method: 'POST', body: { nameHi: 'रीना', nameEn: 'Reena', lang: 'mr', savings: 200 } });
  ok('A6 add a member', add.status === 201 && add.data.member?.nameEn === 'Reena' && add.data.member?.rollNo === 3);
  ok('A6 the first device sees her too', (await a('/api/group')).data.members?.length === 3);
  const bad = await b('/api/groups', { method: 'POST', body: { name: 'x', weeklySaving: 1, pin: '12', members: [] } });
  ok('A6 bad input is a 400, not a 500', bad.status === 400);
  // browser `a` now belongs to the new group; make a fresh one for the rest
}

const c = browser();
await c('/');
await c('/api/reset', { method: 'POST' });

// A7: the CRP cluster
{
  const cl = await c('/api/cluster');
  const gs = cl.data.groups ?? [];
  ok('A7 cluster lists 6 groups, one of them mine', cl.status === 200 && gs.length === 6 && gs.filter((g) => g.own).length === 1, gs.map((g) => `${g.name}:${g.grade}`).join(' '));
  ok('A7 fields', gs.every((g) => typeof g.score === 'number' && typeof g.cashMismatches === 'number' && typeof g.overdueMembers === 'number' && 'lastMeeting' in g && 'village' in g));
  const other = gs.find((g) => !g.own);
  const peek = await c(`/api/meetings/${other.id}`);
  ok('A7 a cluster group cannot be opened as a meeting', peek.status === 404);
}

// A9: share link
{
  const g = await c('/api/group');
  const id = g.data.members[0].id;
  const sh = await c(`/api/members/${id}/share`);
  ok('A9 share returns a url', sh.status === 200 && /\/p\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(sh.data.url ?? ''), sh.data.url?.slice(0, 60));
  const token = sh.data.url?.split('/p/')[1] ?? 'x';
  const pub = await fetch(`${base}/api/p/${token}`);
  const body = await pub.json();
  ok('A9 the public link shows only that passbook, no cookie needed', pub.status === 200 && body.member?.nameEn === g.data.members[0].nameEn && body.history?.length > 0);
  const forged = await fetch(`${base}/api/p/${token.slice(0, -3)}AAA`);
  ok('A9 a changed link is refused', forged.status === 404);
}

const tts = await c('/api/tts', { method: 'POST', body: { text: 'नमस्ते', lang: 'hi-IN' } });
// 402 = Sarvam out of credit: the client falls back to the phone's own voice (37e7fa5)
ok('tts: key not set (503), out of credit (402) or works (200)', [200, 402, 503].includes(tts.status), `status ${tts.status}`);

// a second browser must not see the first one's meeting
const b = browser();
await b('/');
const other = await b(`/api/meetings/${mid}`);
ok("another browser gets 404 on this meeting", other.status === 404);
const bHome = await b('/api/group');
ok('another browser has its own group', bHome.status === 200 && bHome.data.group.id !== state.data.group.id);

// leave this browser's copy clean
await c('/api/reset', { method: 'POST' });

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
