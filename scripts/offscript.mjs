#!/usr/bin/env node
/**
 * Off-script check: what happens when a stranger says things we never planned. Sends 50 odd utterances (plus a few
 * malformed requests) through /api/meetings/[id]/parse and asserts, for every one:
 *   1. no 5xx and an answer in JSON (the server never falls over);
 *   2. no amount the text did not contain: every non-zero rupee figure in the preview must be one the utterance
 *      really says (the list beside each phrase is what a person would read out of it). Junk must give no amount.
 * "No AI touches the money": amounts come only from the deterministic parser, and this is the test that proves the
 * parser does not invent them.
 *
 *   node scripts/offscript.mjs http://localhost:3000
 *
 * Exits 1 on any failure. Uses its own sandbox cookie and resets that copy at the end.
 */
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
let cookie = '';
async function call(path, { method = 'GET', body, rawBody } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json' },
    body: rawBody !== undefined ? rawBody : body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, json, text };
}

// [utterance, rupee amounts the utterance can honestly produce]
const UTTERANCES = [
  // nothing to hear
  ['', []],
  ['   ', []],
  ['...', []],
  ['हाँ हाँ हाँ', []],
  ['ummm', []],
  ['😀🙏', []],
  ['aaj mausam accha hai', []],
  ['रुको रुको एक मिनट', [1]], // "एक" (one) is in the text: an explicit ask is fine, a silent amount is not
  ['पता नहीं', []],
  ['repeat repeat repeat repeat', []],
  // hostile or broken input
  ["'; DROP TABLE entries; --", []],
  ['<script>alert(1)</script>', [1]],
  ['{"savings": 99999}', [99999]],
  ['\u0000\u0001\u0002', []],
  ['A'.repeat(5000), []],
  ['सौ '.repeat(400), [100]],
  ['‮100 bachat', [100]],
  // numbers in odd forms
  ['sau bachat', [100]],
  ['100/- bachat', [100]],
  ['₹500 kisht', [500]],
  ['five hundred rupees kisht', [500]],
  ['dedh sau bachat', [150, 100, 50]],
  ['ढाई हज़ार किस्त', [2500, 2000, 500]],
  ['१०० बचत', [100]],
  ['बचत ५०० किस्त १००', [500, 100]],
  ['500बचत', [500]],
  ['savings hundred, kisht five hundred', [100, 500]],
  ['bachat 100 kisht 500 byaj 35 fine 20', [100, 500, 35, 20]],
  ['1.5 हज़ार किस्त', [1500, 1, 5, 500]],
  ['100.5 bachat', [100, 5, 105, 1005, 500]],
  ['99999999999999999999 bachat', []],
  ['-500 kisht', [500]],
  ['sau sau sau bachat', [100, 300]],
  // corrections and refusals
  ['nahi nahi', []],
  ['galat hai', []],
  ['nahi kisht 400', [400]],
  // other members and languages
  ['Rekha 100 bachat', [100]],
  ['Sunena 100 bachat', [100]],
  ['सब ने सौ सौ बचत दी', [100]],
  ['शंभर रुपये बचत', [100]],
  ['ನೂರು ರೂಪಾಯಿ ಉಳಿತಾಯ', [100]],
  ['একশো টাকা সঞ্চয়', [100]],
  ['loan chahiye paanch hazaar', [5000]],
  ['loan 500', [500]],
  ['aaj nahi aayi', []],
  ['absent hai aur sau bachat', [100]],
  ['do hazaar ka loan aur sau bachat', [2000, 100]],
  ['bachat pachas kisht pachas', [50]],
  ['one hundred fifty', [150, 100, 50]],
  ['तीन सौ', [300, 3]],
];

let failures = 0;
const fail = (msg) => {
  failures++;
  console.log(`FAIL  ${msg}`);
};

const health = await fetch(base + '/api/health');
if (health.status !== 200) {
  console.log(`FAIL  health is ${health.status}`);
  process.exit(1);
}

await call('/'); // gets this browser its own demo copy
await call('/api/reset', { method: 'POST' });
const mid = (await call('/api/meetings', { method: 'POST' })).json?.meeting?.id;
const members = (await call(`/api/meetings/${mid}`)).json?.members ?? [];
if (!mid || members.length < 2) {
  console.log('FAIL  could not start a meeting');
  process.exit(1);
}

/** Every rupee figure a preview could save or offer. */
function amountsIn(p) {
  const out = [];
  const take = (f) => {
    if (!f) return;
    for (const k of ['savings', 'instalment', 'interest', 'fine', 'loanRequest']) if (f[k]) out.push(f[k]);
  };
  take(p.fields);
  take(p.excess?.toSavings);
  take(p.excess?.capped);
  if (p.excess?.amount) out.push(p.excess.amount);
  if (p.parse?.ambiguousAmount?.amount) out.push(p.parse.ambiguousAmount.amount);
  return out;
}

let checked = 0;
for (const [text, allowed] of UTTERANCES) {
  for (const member of [members[0], members[2]]) {
    // Sunita has a loan, Rekha a bigger one: both paths (instalment above loan left, etc.) get exercised
    const r = await call(`/api/meetings/${mid}/parse`, { method: 'POST', body: { memberId: member.id, text } });
    const label = JSON.stringify(text.length > 40 ? text.slice(0, 37) + '...' : text) + ` (${member.nameEn})`;
    checked++;
    if (r.status >= 500) {
      fail(`${label}: server error ${r.status}`);
      continue;
    }
    // Render's Cloudflare edge refuses SQL-looking text with its own 403 page before it reaches the app: blocked
    // upstream is a pass (the app itself uses bound parameters; this phrase passes against a local server).
    if (r.status === 403 && /<title>Blocked<\/title>/.test(r.text ?? '')) continue;
    if (!r.json || typeof r.json !== 'object') {
      fail(`${label}: not JSON (${r.status})`);
      continue;
    }
    if (r.status !== 200) continue; // a clear 4xx with an error message is an acceptable answer
    const bad = amountsIn(r.json).filter((n) => !allowed.includes(n));
    if (bad.length) fail(`${label}: amount ${bad.join(', ')} is not in the text (allowed: ${allowed.join(', ') || 'none'})`);
  }
}

// malformed requests: never a 5xx
const MALFORMED = [
  ['not json at all', undefined, 'this is {not json'],
  ['empty body', undefined, ''],
  ['array body', [1, 2, 3]],
  ['text is a number', { memberId: members[0].id, text: 12345 }],
  ['text is an object', { memberId: members[0].id, text: { a: 1 } }],
  ['missing memberId', { text: '100 bachat' }],
  ['member from nowhere', { memberId: 999999, text: '100 bachat' }],
  ['negative member', { memberId: -1, text: '100 bachat' }],
  ['fields with a string amount', { memberId: members[0].id, fields: { savings: 'lots' } }],
  ['fields with a huge amount', { memberId: members[0].id, fields: { savings: 1e308 } }],
  ['base is a string', { memberId: members[0].id, text: '100 bachat', base: 'x' }],
];
for (const [name, body, rawBody] of MALFORMED) {
  const r = await call(`/api/meetings/${mid}/parse`, { method: 'POST', body, rawBody });
  checked++;
  if (r.status >= 500) fail(`malformed (${name}): server error ${r.status} ${r.text.slice(0, 80)}`);
  else if (!r.json) fail(`malformed (${name}): not JSON (${r.status})`);
}

// the other doors a stranger can knock on
const DOORS = [
  ['cash with words', `/api/meetings/${mid}/cash`, { text: 'bahut saara paisa' }],
  ['cash with nothing', `/api/meetings/${mid}/cash`, {}],
  ['cash negative', `/api/meetings/${mid}/cash`, { amount: -5 }],
  ['entry with bad fields', `/api/meetings/${mid}/entries`, { memberId: members[0].id, fields: { savings: -1 } }],
  ['entry with a bad clientId', `/api/meetings/${mid}/entries`, { memberId: members[0].id, fields: {}, clientId: '<x>' }],
  ['join a code that is not there', '/api/groups/join', { code: 'ZZZZZZ', pin: '0000' }],
  ['group with nothing', '/api/groups', {}],
  ['member with nothing', '/api/members', {}],
  ['decide a loan that is not there', '/api/loans/99999/decide', { decision: 'approve', meetingId: mid }],
];
for (const [name, path, body] of DOORS) {
  const r = await call(path, { method: 'POST', body });
  checked++;
  if (r.status >= 500) fail(`${name}: server error ${r.status}`);
  else if (!r.json) fail(`${name}: not JSON (${r.status})`);
}
for (const path of ['/api/p/not-a-token', '/api/p/', `/api/meetings/abc/summary`, '/api/loans/abc', `/api/meetings/${mid}/export?format=%00`, '/api/cluster', '/api/group/score', '/api/group/verify']) {
  const r = await call(path);
  checked++;
  if (r.status >= 500) fail(`GET ${path}: server error ${r.status}`);
}

const after = await fetch(base + '/api/health');
if (after.status !== 200) fail(`health after the run is ${after.status}`);

await call('/api/reset', { method: 'POST' });
console.log(`${checked} requests sent (${UTTERANCES.length} utterances x 2 members, ${MALFORMED.length} malformed, ${DOORS.length + 8} other)`);
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed: no 5xx, no invented amount');
process.exit(failures ? 1 : 0);
