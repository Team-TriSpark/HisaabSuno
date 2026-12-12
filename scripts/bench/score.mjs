// Pure scoring helpers for the voice bench. No network, no files, so tests/bench-score.test.ts can import this directly.

/** Lowercase, NFC, no zero-width marks, no punctuation, single spaces. Digits are kept as written. */
export function normalizeText(s) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[​-‍⁠﻿]/g, '')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Levenshtein distance between two arrays (words) or strings (characters). */
export function editDistance(a, b) {
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  let prev = new Array(m + 1);
  let cur = new Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m];
}

/** Word error rate: edits over reference words. An empty reference scores 0 when the hypothesis is empty too, else 1. */
export function wer(ref, hyp) {
  const r = normalizeText(ref).split(' ').filter(Boolean);
  const h = normalizeText(hyp).split(' ').filter(Boolean);
  if (r.length === 0) return h.length === 0 ? 0 : 1;
  return editDistance(r, h) / r.length;
}

/** Character error rate on the normalized text, spaces included. */
export function cer(ref, hyp) {
  const r = Array.from(normalizeText(ref));
  const h = Array.from(normalizeText(hyp));
  if (r.length === 0) return h.length === 0 ? 0 : 1;
  return editDistance(r, h) / r.length;
}

/** Nearest-rank percentile (p in 0..100). Empty input gives null. */
export function percentile(values, p) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const rank = Math.max(1, Math.ceil((p / 100) * v.length));
  return v[Math.min(v.length, rank) - 1];
}

const FIELD_KEYS = ['savings', 'instalment', 'interest', 'fine', 'loanRequest', 'absent'];

/** Keep only the fields that are set (non-zero, true), in a fixed order, so two sets compare by value. */
export function setFields(fields) {
  const out = {};
  for (const k of FIELD_KEYS) {
    const v = fields?.[k];
    if (v) out[k] = v;
  }
  return out;
}

/**
 * Exact field match: the parser must read this transcript as a plain entry for the right member with exactly the
 * expected fields. A missing, extra or different amount is a miss; asking back ("unclear") is a miss too, because
 * the bench measures what the engine hands the parser, and a clean transcript should not need asking.
 */
export function fieldsMatch(expect, parsed) {
  if (!parsed || parsed.intent !== 'entry') return false;
  if (expect.memberId != null && parsed.memberId !== expect.memberId) return false;
  if (parsed.ambiguousAmount) return false;
  return JSON.stringify(setFields(parsed.fields)) === JSON.stringify(setFields(expect.fields));
}

/** Demo roster shaped for the parser, plus the Kannada member when the demo seed does not have her yet. */
export function benchRoster(demoMembers) {
  const list = demoMembers.map((m, i) => ({
    id: i + 1,
    rollNo: i + 1,
    nameHi: m.nameHi,
    nameEn: m.nameEn,
    nameLocal: m.nameLocal ?? null,
    lang: m.lang,
    savings: m.savings,
    loanLeft: m.loanLeft,
    usualInstalment: m.usualInstalment,
  }));
  if (!list.some((m) => m.nameEn === 'Lakshmi Gowda')) {
    const id = list.length + 1;
    list.push({
      id,
      rollNo: id,
      nameHi: 'लक्ष्मी गौड़ा',
      nameEn: 'Lakshmi Gowda',
      nameLocal: 'ಲಕ್ಷ್ಮಿ ಗೌಡ',
      lang: 'kn',
      savings: 1200,
      loanLeft: 0,
      usualInstalment: 0,
    });
  }
  return list;
}

/** Speech language tag the engines expect. */
export const LANG_TAG = { hi: 'hi-IN', mr: 'mr-IN', bn: 'bn-IN', kn: 'kn-IN', en: 'en-IN' };

/** Roll up one engine's rows ({ lang, wer, cer, ok, ms|null, error? }) into the numbers the report shows. */
export function summarizeRows(rows) {
  const done = rows.filter((r) => !r.error);
  const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  const ms = done.map((r) => r.ms);
  /** @type {Record<string, { n: number, failed: number, wer: number | null, cer: number | null, fieldAccuracy: number | null }>} */
  const byLang = {};
  for (const lang of [...new Set(rows.map((r) => r.lang))]) {
    const l = rows.filter((r) => r.lang === lang);
    const ld = l.filter((r) => !r.error);
    byLang[lang] = {
      n: l.length,
      failed: l.length - ld.length,
      wer: mean(ld.map((r) => r.wer)),
      cer: mean(ld.map((r) => r.cer)),
      // failures count against accuracy: a clip the engine could not read is a clip we could not save
      fieldAccuracy: l.length ? l.filter((r) => r.ok).length / l.length : null,
    };
  }
  return {
    n: rows.length,
    failed: rows.length - done.length,
    wer: mean(done.map((r) => r.wer)),
    cer: mean(done.map((r) => r.cer)),
    fieldAccuracy: rows.length ? rows.filter((r) => r.ok).length / rows.length : null,
    p50: percentile(ms, 50),
    p95: percentile(ms, 95),
    byLang,
  };
}
