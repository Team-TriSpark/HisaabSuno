/**
 * Bank-ready score from the five NRLM Panchsutra principles. Pure: no I/O, no clock (the caller passes `today`).
 * Each principle is worth 0-20, the total is 0-100 (the sum of the five rounded parts), grade A >= 80, B 60-79,
 * C < 60. Every measure below is exact; the choices are also written in docs/DECISIONS.md.
 *
 * Window: the last 12 closed meetings (`WINDOW`), newest first, for measures 2-5. Measure 1 uses calendar weeks.
 *
 * 1. Regular meetings (panchsutra: niyamit baithak). Weeks are counted back from `today` in 7-day blocks:
 *    block 0 is today and the 6 days before it. Score = weeks with at least one closed meeting / weeks in the
 *    window x 20. The window is 12 weeks, or fewer for a young group (weeks since its first meeting + 1), so a
 *    group started 5 weeks ago is not punished for the weeks before it existed.
 * 2. Regular savings (niyamit bachat). Among present member-meetings (not absent) in the window, the share where
 *    the member saved at least the group's weekly saving. Absent members are not counted here; absence shows in
 *    measure 1 only through meetings not held. Score = share x 20.
 * 3. Inter-loaning (aapsi len-den). Two halves of 10. Spread: share of members who borrowed (loan money in use now,
 *    or a loan paid out inside the window), full marks at half the members borrowing. Use: loan money outstanding
 *    as a share of the group's savings, full marks at 60% (savings left idle earn nothing; a group cannot lend
 *    out everything). Score = 10 x min(1, spread / 0.5) + 10 x min(1, use / 0.6).
 * 4. Timely repayment (samay par vapasi). An instalment is due when a member had a loan before the meeting:
 *    due = min(her usual weekly instalment, loan before the meeting). It is on time if she was present and paid at
 *    least the due amount at that meeting. Score = on time / due x 20. No instalments due in the window = 20 (there
 *    was nothing to be late on; measure 3 already marks a group that does not lend).
 * 5. Books up to date (sahi hisaab). Share of window meetings closed with the counted cash equal to the expected
 *    cash AND no member left without an entry. A meeting with no cash count is not a match. Score = share x 20.
 *
 * `fix` is the one improvement worth the most points: the principle with the largest gap to 20 (the earlier
 * principle wins a tie), described with the real numbers behind it, in Hindi and English.
 */

export const WINDOW = 12;
export const WEEKS_WINDOW = 12;
export const MAX_PART = 20;

export type PartKey = 'meetings' | 'savings' | 'interloan' | 'repayment' | 'books';
export type Grade = 'A' | 'B' | 'C';

export interface ScoreEntry {
  memberId: number;
  absent: boolean;
  savings: number;
  instalment: number;
  /** instalment due at this meeting (0 when the member had no loan before it) */
  due: number;
}

export interface ScoreMeeting {
  date: string;
  /** counted cash equals expected cash */
  cashMatch: boolean;
  /** members with no entry when the meeting was closed */
  pending: number;
  entries: ScoreEntry[];
}

export interface ScoreMember {
  id: number;
  nameHi: string;
  nameEn: string;
  savings: number;
  loanLeft: number;
}

export interface ScoreInput {
  /** YYYY-MM-DD, the day the score is for */
  today: string;
  weeklySaving: number;
  members: ScoreMember[];
  /** closed meetings, with entries, in any order; the newest WINDOW are used for measures 2-5 */
  meetings: ScoreMeeting[];
  /** dates of ALL closed meetings (measure 1 looks further back than the entries) */
  meetingDates?: string[];
  /** members who were paid a loan inside the window */
  borrowedInWindow: number[];
}

export interface ScorePart {
  key: PartKey;
  score: number;
  max: 20;
  detail: string;
  detailHi: string;
}

export interface Score {
  total: number;
  grade: Grade;
  parts: ScorePart[];
  fix: { hi: string; en: string };
  meetingsCounted: number;
}

const DAY = 86_400_000;
const dayNum = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : NaN;
};

export function gradeOf(total: number): Grade {
  return total >= 80 ? 'A' : total >= 60 ? 'B' : 'C';
}

const pct = (x: number) => Math.round(x * 100);
const part20 = (share: number) => Math.round(Math.max(0, Math.min(1, share)) * MAX_PART);

export function newestMeetings(input: Pick<ScoreInput, 'meetings'>): ScoreMeeting[] {
  return [...input.meetings].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, WINDOW);
}

/** Weeks (7-day blocks back from today) in the window, and how many of them had a closed meeting. */
export function weekCoverage(today: string, dates: string[]): { weeks: number; held: number } {
  const t = dayNum(today);
  const days = dates.map(dayNum).filter((d) => Number.isFinite(d) && d <= t);
  if (!days.length) return { weeks: WEEKS_WINDOW, held: 0 };
  const first = Math.min(...days);
  const weeks = Math.max(1, Math.min(WEEKS_WINDOW, Math.floor((t - first) / 7) + 1));
  const blocks = new Set<number>();
  for (const d of days) {
    const b = Math.floor((t - d) / 7);
    if (b < weeks) blocks.add(b);
  }
  return { weeks, held: blocks.size };
}

/** Per member: meetings (of the window) where she was present and saved less than the weekly saving. */
export function savingsShortfalls(input: ScoreInput, ms: ScoreMeeting[] = newestMeetings(input)): Map<number, number> {
  const out = new Map<number, number>();
  if (input.weeklySaving <= 0) return out;
  for (const m of ms) {
    for (const e of m.entries) {
      if (!e.absent && e.savings < input.weeklySaving) out.set(e.memberId, (out.get(e.memberId) ?? 0) + 1);
    }
  }
  return out;
}

/** Per member: meetings (of the newest `last`) where an instalment was due and not paid in full. */
export function lateInstalments(input: ScoreInput, last = WINDOW): Map<number, number> {
  const out = new Map<number, number>();
  for (const m of newestMeetings(input).slice(0, last)) {
    for (const e of m.entries) {
      if (e.due > 0 && (e.absent || e.instalment < e.due)) out.set(e.memberId, (out.get(e.memberId) ?? 0) + 1);
    }
  }
  return out;
}

/** Members who still owe money and were late in at least `min` of the newest `last` meetings. */
export function overdueMembers(input: ScoreInput, last = 4, min = 2): ScoreMember[] {
  const late = lateInstalments(input, last);
  return input.members.filter((m) => m.loanLeft > 0 && (late.get(m.id) ?? 0) >= min);
}

const nameOf = (members: ScoreMember[], id: number, hi: boolean) => {
  const m = members.find((x) => x.id === id);
  return m ? (hi ? m.nameHi : m.nameEn) : '';
};

export function computeScore(input: ScoreInput): Score {
  const ms = newestMeetings(input);
  const n = ms.length;
  const dates = input.meetingDates ?? input.meetings.map((m) => m.date);
  const members = input.members;

  // 1 meetings
  const cov = weekCoverage(input.today, dates);
  const meetingsShare = n === 0 ? 0 : cov.held / cov.weeks;
  const meetingsMissed = cov.weeks - cov.held;

  // 2 savings
  let present = 0;
  let saved = 0;
  for (const m of ms) {
    for (const e of m.entries) {
      if (e.absent) continue;
      present++;
      if (input.weeklySaving <= 0 || e.savings >= input.weeklySaving) saved++;
    }
  }
  const savingsShare = present === 0 ? 0 : saved / present;
  const shortfalls = savingsShare < 1 ? savingsShortfalls(input, ms) : new Map<number, number>();
  const twice = [...shortfalls.values()].filter((c) => c >= 2).length;
  const once = shortfalls.size;

  // 3 inter-loaning
  const totalSavings = members.reduce((s, m) => s + m.savings, 0);
  const outstanding = members.reduce((s, m) => s + m.loanLeft, 0);
  const borrowers = new Set<number>(input.borrowedInWindow);
  for (const m of members) if (m.loanLeft > 0) borrowers.add(m.id);
  const memberIds = new Set(members.map((m) => m.id));
  const borrowerCount = [...borrowers].filter((id) => memberIds.has(id)).length;
  const spread = members.length === 0 ? 0 : borrowerCount / members.length;
  const use = totalSavings <= 0 ? 0 : outstanding / totalSavings;
  const interScore = n === 0 ? 0 : Math.round(10 * Math.min(1, spread / 0.5) + 10 * Math.min(1, use / 0.6));

  // 4 repayment
  let due = 0;
  let onTime = 0;
  for (const m of ms) {
    for (const e of m.entries) {
      if (e.due <= 0) continue;
      due++;
      if (!e.absent && e.instalment >= e.due) onTime++;
    }
  }
  const repayShare = due === 0 ? (n === 0 ? 0 : 1) : onTime / due;
  const late = lateInstalments(input);
  const lateTotal = [...late.values()].reduce((a, b) => a + b, 0);
  const worstLate = [...late.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];

  // 5 books
  const clean = ms.filter((m) => m.cashMatch && m.pending === 0).length;
  const booksShare = n === 0 ? 0 : clean / n;
  const cashOff = ms.filter((m) => !m.cashMatch).length;
  const pendingOff = ms.filter((m) => m.pending > 0).length;

  const parts: ScorePart[] = [
    {
      key: 'meetings',
      score: part20(meetingsShare),
      max: 20,
      detail: n === 0 ? 'No closed meeting yet.' : `${cov.held} of the last ${cov.weeks} weeks had a meeting.`,
      detailHi: n === 0 ? 'अभी कोई मीटिंग बंद नहीं हुई।' : `पिछले ${cov.weeks} हफ़्तों में ${cov.held} हफ़्ते मीटिंग हुई।`,
    },
    {
      key: 'savings',
      score: part20(savingsShare),
      max: 20,
      detail: present === 0 ? 'No savings recorded yet.' : `${saved} of ${present} present member-meetings saved the weekly amount (${pct(savingsShare)}%).`,
      detailHi: present === 0 ? 'अभी कोई बचत दर्ज नहीं है।' : `${present} में से ${saved} बार पूरी साप्ताहिक बचत जमा हुई (${pct(savingsShare)}%)।`,
    },
    {
      key: 'interloan',
      score: Math.max(0, Math.min(MAX_PART, interScore)),
      max: 20,
      detail: `${borrowerCount} of ${members.length} members have borrowed; loans out are ${pct(use)}% of the group's savings.`,
      detailHi: `${members.length} में से ${borrowerCount} सदस्यों ने लोन लिया; बचत का ${pct(use)}% लोन में लगा है।`,
    },
    {
      key: 'repayment',
      score: part20(repayShare),
      max: 20,
      detail: due === 0 ? (n === 0 ? 'No meetings yet.' : 'No instalments were due.') : `${onTime} of ${due} instalments were paid on time (${pct(repayShare)}%).`,
      detailHi: due === 0 ? (n === 0 ? 'अभी कोई मीटिंग नहीं।' : 'कोई किस्त बकाया नहीं थी।') : `${due} में से ${onTime} किस्तें समय पर आईं (${pct(repayShare)}%)।`,
    },
    {
      key: 'books',
      score: part20(booksShare),
      max: 20,
      detail: n === 0 ? 'No closed meeting yet.' : `${clean} of ${n} meetings closed with matching cash and every member entered.`,
      detailHi: n === 0 ? 'अभी कोई मीटिंग बंद नहीं हुई।' : `${n} में से ${clean} मीटिंग में नकद मिला और सभी सदस्य दर्ज थे।`,
    },
  ];
  const total = parts.reduce((s, p) => s + p.score, 0);

  // the biggest gap decides the fix; the earlier principle wins a tie
  let worst = parts[0];
  for (const p of parts) if (MAX_PART - p.score > MAX_PART - worst.score) worst = p;
  let fix: { hi: string; en: string };
  if (n === 0) {
    fix = { hi: 'पहली मीटिंग करें और बंद करें; तब स्कोर बनेगा।', en: 'Hold and close your first meeting; then the score appears.' };
  } else if (worst.score >= MAX_PART) {
    fix = { hi: 'सब ठीक है। इसी तरह जारी रखें।', en: 'Everything is on track. Keep going.' };
  } else {
    switch (worst.key) {
      case 'meetings':
        fix = {
          hi: `${meetingsMissed} हफ़्ते कोई मीटिंग नहीं हुई। हर हफ़्ते एक ही दिन मीटिंग करें।`,
          en: `${meetingsMissed} week${meetingsMissed === 1 ? '' : 's'} had no meeting. Meet every week on the same day.`,
        };
        break;
      case 'savings':
        fix =
          twice > 0
            ? {
                hi: `${twice} सदस्यों की बचत दो या ज़्यादा बार कम रही। उनसे पूरी बचत जमा करवाएँ।`,
                en: `${twice} member${twice === 1 ? '' : 's'} missed savings twice or more. Follow up so every present member saves the full amount.`,
              }
            : {
                hi: `${once} सदस्यों की बचत एक बार कम रही। पूरी साप्ताहिक बचत जमा करवाएँ।`,
                en: `${once} member${once === 1 ? '' : 's'} missed savings once. Collect the full weekly saving from every present member.`,
              };
        break;
      case 'interloan':
        fix =
          spread < 0.5
            ? {
                hi: `${members.length} में से सिर्फ़ ${borrowerCount} सदस्यों ने लोन लिया। बचत ज़्यादा सदस्यों में बाँटें।`,
                en: `Only ${borrowerCount} of ${members.length} members have borrowed. Lend the savings out to more members.`,
              }
            : {
                hi: `बचत का सिर्फ़ ${pct(use)}% लोन में लगा है। बचत को बेकार न पड़ा रहने दें।`,
                en: `Only ${pct(use)}% of the savings is lent out. Do not leave the savings idle.`,
              };
        break;
      case 'repayment': {
        const who = worstLate ? nameOf(members, worstLate[0], false) : '';
        const whoHi = worstLate ? nameOf(members, worstLate[0], true) : '';
        fix = {
          hi: `${lateTotal} किस्तें समय पर नहीं आईं${whoHi ? `, सबसे ज़्यादा ${whoHi} की` : ''}। किस्त की तारीख़ याद दिलाएँ।`,
          en: `${lateTotal} instalment${lateTotal === 1 ? ' was' : 's were'} not paid on time${who ? `, most of them ${who}'s` : ''}. Remind members of the due date.`,
        };
        break;
      }
      case 'books': {
        const bits = [];
        const bitsHi = [];
        if (cashOff) {
          bits.push(`${cashOff} meeting${cashOff === 1 ? '' : 's'} closed without matching cash`);
          bitsHi.push(`${cashOff} मीटिंग में नकद नहीं मिला`);
        }
        if (pendingOff) {
          bits.push(`${pendingOff} meeting${pendingOff === 1 ? '' : 's'} closed with members missing`);
          bitsHi.push(`${pendingOff} मीटिंग में सदस्य दर्ज नहीं थे`);
        }
        fix = {
          hi: `${bitsHi.join(', ')}। बंद करने से पहले नकद गिनें और सबको दर्ज करें।`,
          en: `${bits.join('; ')}. Count the cash and enter every member before closing.`,
        };
        break;
      }
    }
  }
  return { total, grade: gradeOf(total), parts, fix, meetingsCounted: n };
}
