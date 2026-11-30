#!/usr/bin/env node
/**
 * Smoke test against a running app: a full meeting through the same API the screen uses, plus the checks that
 * matter on the live link (health, pages, per-browser isolation, "key not set").
 *
 *   node scripts/smoke.mjs http://localhost:3000
 *   node scripts/smoke.mjs https://<app>.onrender.com
 *
 * Exits 1 on the first failure. Uses its own sandbox cookie, so it never touches a judge's demo group.
 */
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failures++;
  return cond;
};

/** One browser: keeps its own cookie. */
function browser() {
  let cookie = '';
  return async function call(path, { method = 'GET', body } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data, cookie };
  };
}

const t0 = Date.now();
const health = await fetch(base + '/api/health').then(async (r) => ({ status: r.status, data: await r.json() }));
ok('health', health.status === 200 && health.data.ok === true, `store=${health.data.store} (${Date.now() - t0} ms)`);

const a = browser();
const home = await a('/');
ok('home page', home.status === 200 && String(home.data).includes('Jai Maa Durga'), `cookie set: ${Boolean(home.cookie)}`);
ok('fresh copy: reset this browser', (await a('/api/reset', { method: 'POST' })).status === 200);

const start = await a('/api/meetings', { method: 'POST' });
ok('start meeting', start.status === 201);
const mid = start.data.meeting.id;
const state = await a(`/api/meetings/${mid}`);
const members = state.data.members;
ok('roster of 8', members.length === 8);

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
];
let saved = 0;
for (let i = 0; i < members.length; i++) {
  const m = members[i];
  const p = await a(`/api/meetings/${mid}/parse`, { method: 'POST', body: { memberId: m.id, text: phrases[i] } });
  if (!ok(`parse ${m.nameEn}`, p.status === 200 && p.data.fields && p.data.readback, p.data.readback?.text?.slice(0, 50) ?? JSON.stringify(p.data).slice(0, 80))) continue;
  const s = await a(`/api/meetings/${mid}/entries`, { method: 'POST', body: { memberId: m.id, fields: p.data.fields } });
  if (s.status === 201) saved++;
}
ok('all 8 entries saved', saved === 8);

const sum = await a(`/api/meetings/${mid}/summary`);
const expected = sum.data.expected;
ok('summary', sum.status === 200 && sum.data.pending.length === 0, `expected cash ₹${expected}`);
const cash = await a(`/api/meetings/${mid}/cash`, { method: 'POST', body: { amount: expected - 100 } });
ok('cash short by 100 detected', cash.status === 200 && cash.data.check?.difference === -100, cash.data.textEn);
{ const cl = await a(`/api/meetings/${mid}/close`, { method: 'POST', body: {} }); ok('close meeting', cl.status === 200, cl.status === 200 ? '' : `${cl.status} ${JSON.stringify(cl.data).slice(0, 200)}`); }
const reg = await a(`/meetings/${mid}/register`);
ok('register page', reg.status === 200);
ok('passbook page', (await a(`/members/${members[0].id}`)).status === 200);

// a second browser must not see the first one's meeting
const b = browser();
await b('/');
const other = await b(`/api/meetings/${mid}`);
ok("another browser gets 404 on this meeting", other.status === 404);
const bHome = await b('/api/group');
ok('another browser has its own group', bHome.status === 200 && bHome.data.group.id !== state.data.group.id);

const tts = await a('/api/tts', { method: 'POST', body: { text: 'नमस्ते', lang: 'hi' } });
ok('Sarvam off: tts says key not set (503) or works (200)', tts.status === 503 || tts.status === 200, `status ${tts.status}`);

// leave this browser's copy clean
await a('/api/reset', { method: 'POST' });

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
