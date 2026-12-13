/**
 * Roster import: turn a member list pasted from LokOS, e-Shakti, Excel (tab separated) or a CSV file into the members a
 * new group is created with. Pure and client-safe. It never invents a value: a cell that is not a clear whole-rupee
 * number is left out and reported as a problem, never rounded or guessed.
 *
 * The column names of our own member export (GROUP_HEADER in export.ts) are understood, so an exported file imports back.
 */
import { langName } from './lang-names';
import { REGISTERED_LANGS } from './lang/registry';
import { localScriptLang } from './parse/normalize';

/** Same value as MAX_MEMBERS in groups.ts (that file is server-only); a test keeps the two equal. */
export const ROSTER_MAX_MEMBERS = 60;
const MAX_MONEY = 10_000_000;

export interface ParsedMember {
  nameHi: string;
  nameEn: string;
  /** only set when the sheet had a language cell, or the name is in a regional script */
  lang?: string;
  savings?: number;
  loanLeft?: number;
  usualInstalment?: number;
}

export interface RosterProblem {
  /** 1-based line of the pasted text (the header line counts) */
  row: number;
  message: string;
  /** the same note in Hindi, for the Hindi screen */
  messageHi: string;
}

export interface RosterResult {
  members: ParsedMember[];
  problems: RosterProblem[];
}

type Field = 'name' | 'nameHi' | 'nameEn' | 'savings' | 'loan' | 'instalment' | 'lang';

const HEADER_ALIASES: Record<Field, string[]> = {
  name: ['name', 'member name', 'member', 'name of member', 'नाम', 'सदस्य का नाम', 'सदस्य', 'सदस्य नाम'],
  nameHi: ['member name hindi', 'name hindi', 'hindi name', 'हिंदी नाम', 'हिन्दी नाम'],
  nameEn: ['member name english', 'name english', 'english name'],
  savings: ['savings', 'total savings', 'savings balance', 'saving', 'बचत', 'कुल बचत'],
  loan: ['loan', 'loan outstanding', 'loan left', 'loan balance', 'outstanding loan', 'outstanding', 'बाकी लोन', 'बकाया लोन', 'लोन', 'बकाया'],
  instalment: ['instalment', 'installment', 'usual instalment', 'usual installment', 'weekly instalment', 'weekly installment', 'emi', 'किस्त'],
  lang: ['language', 'lang', 'भाषा'],
};
/** columns we know and deliberately ignore (a serial number is not a name) */
const IGNORED_HEADERS = ['member no', 'sr no', 's no', 'sno', 'no', 'sr', 'serial', 'क्रम', 'क्रमांक', 'सं', 'क्र सं'];

function normHeader(s: string): string {
  let t = s.replace(/^\uFEFF/, '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  t = t.replace(/\s+(rs|inr|rupees|rupee)$/, '');
  return t.replace(/\s+/g, ' ');
}

const HEADER_LOOKUP = new Map<string, Field | 'ignore'>();
for (const [f, list] of Object.entries(HEADER_ALIASES) as Array<[Field, string[]]>) for (const a of list) HEADER_LOOKUP.set(normHeader(a), f);
for (const a of IGNORED_HEADERS) HEADER_LOOKUP.set(normHeader(a), 'ignore');

/** Quote-aware split of the whole text into rows of cells. Blank lines stay as rows so row numbers match the paste. */
function splitRows(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

function detectDelimiter(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  if (first.includes('\t')) return '\t';
  const commas = (first.match(/,/g) ?? []).length;
  const semis = (first.match(/;/g) ?? []).length;
  return semis > commas ? ';' : ',';
}

const DEVANAGARI_DIGITS = '०१२३४५६७८९';
const EMPTY_MARKS = new Set(['', '-', '–', '—', 'nil', 'na', 'n/a', 'none']);

/** ok:undefined means "no value" (empty cell); err is a reason; never rounds. */
function parseAmount(raw: string): { ok?: number; err?: string; errHi?: string } {
  let t = raw.trim();
  if (EMPTY_MARKS.has(t.toLowerCase())) return {};
  t = t.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
  t = t.replace(/₹|rs\.?|inr|रु\.?|रुपये|\/-|\/=/gi, '').replace(/[\s,]/g, '');
  if (t === '') return { err: `"${raw.trim()}" is not an amount`, errHi: `"${raw.trim()}" रकम नहीं है` };
  if (/^-\d/.test(t) || /^\(\d/.test(t)) return { err: `"${raw.trim()}" is negative`, errHi: `"${raw.trim()}" ऋण (माइनस) में है` };
  const m = /^(\d+)(?:\.(\d*))?$/.exec(t);
  if (!m) return { err: `"${raw.trim()}" is not a clear number`, errHi: `"${raw.trim()}" साफ़ संख्या नहीं है` };
  if (m[2] && /[1-9]/.test(m[2])) return { err: `"${raw.trim()}" has paise; whole rupees only`, errHi: `"${raw.trim()}" में पैसे हैं; सिर्फ़ पूरे रुपये` };
  const n = Number(m[1]);
  if (!Number.isSafeInteger(n) || n > MAX_MONEY) return { err: `"${raw.trim()}" is too large`, errHi: `"${raw.trim()}" बहुत बड़ी रकम है` };
  return { ok: n };
}

let LANG_LOOKUP: Map<string, string> | null = null;
function langLookup(): Map<string, string> {
  if (LANG_LOOKUP) return LANG_LOOKUP;
  const m = new Map<string, string>();
  for (const code of REGISTERED_LANGS) {
    m.set(code.toLowerCase(), code);
    const n = langName(code);
    if (n) {
      m.set(n.en.toLowerCase(), code);
      m.set(n.native.toLowerCase(), code);
    }
  }
  m.set('हिन्दी', 'hi');
  m.set('odia', 'od');
  m.set('oriya', 'od');
  m.set('or', 'od');
  m.set('punjabi', 'pa');
  return (LANG_LOOKUP = m);
}

const isDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);
const isLatin = (s: string) => /[A-Za-z]/.test(s);

export function parseRoster(text: string): RosterResult {
  const members: ParsedMember[] = [];
  const problems: RosterProblem[] = [];
  const src = text.replace(/^\uFEFF/, '');
  if (src.trim() === '') return { members, problems };

  const rows = splitRows(src, detectDelimiter(src));

  // header: the first non-blank row, if any cell is a known column name
  const firstIdx = rows.findIndex((r) => r.some((c) => c.trim() !== ''));
  const cols: Partial<Record<Field, number>> = {};
  let start = firstIdx;
  const known = rows[firstIdx].map((c) => HEADER_LOOKUP.get(normHeader(c)));
  if (known.some((k) => k !== undefined && k !== 'ignore')) {
    start = firstIdx + 1;
    known.forEach((k, i) => {
      if (k && k !== 'ignore' && cols[k] === undefined) cols[k] = i;
    });
    if (cols.name === undefined && cols.nameHi === undefined && cols.nameEn === undefined) {
      const free = known.findIndex((k) => k === undefined);
      if (free < 0) {
        problems.push({ row: firstIdx + 1, message: 'no name column found in the header', messageHi: 'हेडर में नाम का कॉलम नहीं मिला' });
        return { members, problems };
      }
      cols.name = free;
      problems.push({ row: firstIdx + 1, message: 'no name column in the header; used the first unnamed column', messageHi: 'हेडर में नाम का कॉलम नहीं; पहला बिना नाम वाला कॉलम लिया' });
    }
  } else {
    cols.name = 0;
    cols.savings = 1;
    cols.loan = 2;
  }

  const seen = new Map<string, number>();
  let capped = false;
  for (let r = start; r < rows.length; r++) {
    const cells = rows[r];
    if (cells.every((c) => c.trim() === '')) continue;
    const row = r + 1;
    const cell = (f: Field) => (cols[f] === undefined ? '' : (cells[cols[f]!] ?? '').replace(/\s+/g, ' ').trim());
    const bad = (message: string, messageHi: string) => problems.push({ row, message, messageHi });

    const nameCell = cell('name');
    const hiCell = cell('nameHi');
    const enCell = cell('nameEn');
    let nameHi = hiCell;
    let nameEn = enCell;
    // a plain name column: Devanagari is Hindi; Latin is English and also used as the Hindi name as-is (no transliteration)
    if (nameCell) {
      if (!nameEn && isLatin(nameCell) && !isDevanagari(nameCell)) nameEn = nameCell;
      if (!nameHi) nameHi = nameCell;
      if (!nameEn) nameEn = nameCell;
    }
    if (!nameHi && nameEn) nameHi = nameEn;
    if (!nameEn) nameEn = nameHi;
    if (!nameHi) {
      bad('no name in this row; skipped', 'इस पंक्ति में नाम नहीं; छोड़ दी');
      continue;
    }
    if (nameHi.length > 60 || nameEn.length > 60 || /[\u0000-\u001f<>]/.test(nameHi + nameEn)) {
      bad('name must be 1 to 60 characters without < or >; skipped', 'नाम 1 से 60 अक्षर का हो, < या > के बिना; छोड़ दी');
      continue;
    }
    if (members.length >= ROSTER_MAX_MEMBERS) {
      if (!capped) bad(`a group holds at most ${ROSTER_MAX_MEMBERS} members; this row and the rest were left out`, `एक समूह में ज़्यादा से ज़्यादा ${ROSTER_MAX_MEMBERS} सदस्य; यह और आगे की पंक्तियाँ छोड़ दीं`);
      capped = true;
      continue;
    }

    const m: ParsedMember = { nameHi, nameEn };
    for (const [f, key, label, labelHi] of [
      ['savings', 'savings', 'savings', 'बचत'],
      ['loan', 'loanLeft', 'loan left', 'बाकी लोन'],
      ['instalment', 'usualInstalment', 'instalment', 'किस्त'],
    ] as const) {
      const a = parseAmount(cell(f));
      if (a.err) bad(`${label}: ${a.err}; left out`, `${labelHi}: ${a.errHi}; छोड़ दी`);
      else if (a.ok !== undefined) m[key] = a.ok;
    }

    const langCell = cell('lang');
    if (langCell) {
      const code = langLookup().get(langCell.toLowerCase());
      if (code) m.lang = code;
      else {
        m.lang = 'hi';
        bad(`language "${langCell}" is not known; Hindi used`, `भाषा "${langCell}" पहचानी नहीं; हिंदी रखी`);
      }
    } else {
      const byScript = localScriptLang(nameHi);
      if (byScript) m.lang = byScript;
    }

    const key = nameHi.toLowerCase();
    const prev = seen.get(key);
    if (prev !== undefined) bad(`same name as row ${prev}; kept, but tell them apart (add a surname)`, `पंक्ति ${prev} जैसा ही नाम; रखा है, पर उपनाम जोड़कर अलग कीजिए`);
    else seen.set(key, row);
    members.push(m);
  }
  return { members, problems };
}
