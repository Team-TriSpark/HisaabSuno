/**
 * Small pure helpers behind the new screens: plain-word score labels, the CRP "needs a visit" order,
 * read-back word highlighting, share links, and the count-up curve. Tested in tests/ui-view.test.ts.
 */
import type { ClusterGroup, PartKey, Score } from './api';

/** Panchsutra measures in the words a member uses, not NRLM jargon. */
export const PART_LABEL: Record<PartKey, { hi: string; en: string }> = {
  meetings: { hi: 'हर हफ्ते मीटिंग', en: 'Meets every week' },
  savings: { hi: 'हर हफ्ते बचत', en: 'Saves every week' },
  interloan: { hi: 'आपस में लोन', en: 'Lends to members' },
  repayment: { hi: 'किस्त समय पर', en: 'Repays on time' },
  books: { hi: 'हिसाब पूरा', en: 'Books up to date' },
};

export const GRADE_WORD: Record<'A' | 'B' | 'C', { hi: string; en: string }> = {
  A: { hi: 'बैंक लोन के लिए तैयार', en: 'Ready for a bank loan' },
  B: { hi: 'लगभग तैयार', en: 'Almost ready' },
  C: { hi: 'अभी मेहनत चाहिए', en: 'Needs work first' },
};

/** Tone of one bar: green when strong, turmeric when middling, red when weak. */
export function partTone(score: number, max: number): 'ok' | 'mid' | 'low' {
  const r = max > 0 ? score / max : 0;
  return r >= 0.8 ? 'ok' : r >= 0.5 ? 'mid' : 'low';
}

/** The spoken score summary, short sentences (read aloud by "सुनाओ"). */
export function scoreSpeech(s: Score, lang: 'hi' | 'en'): string {
  if (lang === 'en') {
    return `Your group scores ${s.total} out of 100. Grade ${s.grade}: ${GRADE_WORD[s.grade].en}. ${s.fix.en}`;
  }
  return `आपके समूह का स्कोर 100 में से ${s.total} है। ग्रेड ${s.grade}, ${GRADE_WORD[s.grade].hi}। ${s.fix.hi}`;
}

export interface VisitReason {
  hi: string;
  en: string;
}

/** Why a CRP should visit this group, most urgent first. Empty = all well. */
export function visitReasons(g: ClusterGroup, today = new Date()): VisitReason[] {
  const out: VisitReason[] = [];
  if (g.cashMismatches > 0) out.push({ hi: `${g.cashMismatches} मीटिंग में कैश नहीं मिला`, en: `Cash did not match in ${g.cashMismatches} meeting${g.cashMismatches > 1 ? 's' : ''}` });
  if (g.overdueMembers > 0) out.push({ hi: `${g.overdueMembers} सदस्यों की किस्त बाकी`, en: `${g.overdueMembers} member${g.overdueMembers > 1 ? 's' : ''} behind on instalments` });
  const days = daysSince(g.lastMeeting, today);
  if (days === null) out.push({ hi: 'अभी कोई मीटिंग नहीं', en: 'No meeting yet' });
  else if (days > 10) out.push({ hi: `${days} दिन से मीटिंग नहीं`, en: `No meeting for ${days} days` });
  if (g.grade === 'C') out.push({ hi: 'स्कोर कम (ग्रेड C)', en: 'Low score (grade C)' });
  return out;
}

export function daysSince(iso: string | null, today = new Date()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((today.getTime() - t) / 86_400_000));
}

/** Higher = visit sooner. Cash mismatches weigh most (money may be missing), then overdue loans, then silence. */
export function visitPriority(g: ClusterGroup, today = new Date()): number {
  const days = daysSince(g.lastMeeting, today);
  const gradePts = g.grade === 'C' ? 15 : g.grade === 'B' ? 5 : g.grade === null ? 10 : 0;
  return g.cashMismatches * 30 + g.overdueMembers * 10 + (days === null ? 25 : Math.min(days, 60) * 0.5) + gradePts + (100 - (g.score ?? 50)) * 0.1;
}

export function sortForVisits(groups: ClusterGroup[], today = new Date()): ClusterGroup[] {
  return [...groups].sort((a, b) => visitPriority(b, today) - visitPriority(a, today) || a.name.localeCompare(b.name));
}

/** Word index for a speech boundary at `charIndex` in `text` (words split on whitespace). */
export function wordIndexAt(text: string, charIndex: number): number {
  const before = text.slice(0, Math.max(0, charIndex));
  const n = before.split(/\s+/).filter(Boolean).length;
  // a boundary at the start of a word points at that word; mid-word belongs to the current word
  const atWordStart = charIndex === 0 || /\s/.test(text[charIndex - 1] ?? ' ');
  return atWordStart ? n : Math.max(0, n - 1);
}

/** Split for highlighting: words with their trailing spaces kept, so joined back the text is unchanged. */
export function splitWords(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [];
}

/** Estimated speaking time for the progress-bar fallback (about 13 characters a second at rate 0.92). */
export function estimateSpeechMs(text: string): number {
  return Math.max(1200, Math.round(text.length * 75));
}

/** WhatsApp share link with the message and the passbook URL. */
export function whatsappUrl(message: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${message}\n${url}`)}`;
}

/** Ease-out cubic, for the balance count-up. */
export function easeOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 3);
}

/** Value shown at time t (0..1) while counting from `from` to `to`: integers only, ends exactly on `to`. */
export function countValue(from: number, to: number, t: number): number {
  if (t >= 1) return to;
  return Math.round(from + (to - from) * easeOut(t));
}
