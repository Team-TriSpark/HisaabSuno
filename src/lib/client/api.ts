/**
 * Typed browser client for the Round 3 endpoints (docs/R3_SPEC.md §4), one function per endpoint.
 * Never throws: every call returns an ApiResult, so screens can show a state instead of crashing.
 *   - `missing`: the route is not deployed yet (Next's HTML 404, not our JSON error) -> "coming soon"
 *   - `offline`: fetch itself failed (no network)
 *   - otherwise `status` + `error` from the server's `{ error }` body
 */

import type { LoanBrief } from '@/lib/loanbrief';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; missing: boolean; offline: boolean };

export type PartKey = 'meetings' | 'savings' | 'interloan' | 'repayment' | 'books';
export interface ScorePart {
  key: PartKey;
  score: number;
  max: number;
  detail: string;
  /** the same detail in Hindi (backend adds it) */
  detailHi?: string;
}
export interface Score {
  total: number;
  grade: 'A' | 'B' | 'C';
  parts: ScorePart[];
  fix: { hi: string; en: string };
  meetingsCounted: number;
}

export type LoanStatus = 'requested' | 'approved' | 'rejected' | 'disbursed' | 'closed';
export interface Loan {
  id: number;
  memberId: number;
  memberName: string;
  amount: number;
  status: LoanStatus;
  requestedMeetingId: number | null;
  weeks: number;
  ratePctMonth: number;
  weeklyInstalment: number;
  outstanding: number;
  /** on requests only: the facts read to the group before it votes (src/lib/loanbrief.ts) */
  brief?: LoanBrief;
}
export interface ScheduleRow {
  week: number;
  due: string;
  principal: number;
  interest: number;
}
export interface LoanDetail {
  loan: Loan;
  schedule: ScheduleRow[];
  payments: Array<{ meetingId?: number; date?: string; amount: number }>;
}

export interface Verify {
  ok: boolean;
  entries: number;
  firstBreak?: { meetingId: number; memberId: number };
}

export interface NewMember {
  nameHi: string;
  nameEn?: string;
  lang?: string;
  savings?: number;
  loanLeft?: number;
}

export interface ClusterGroup {
  id: number;
  name: string;
  village: string | null;
  lastMeeting: string | null;
  score: number | null;
  grade: 'A' | 'B' | 'C' | null;
  cashMismatches: number;
  overdueMembers: number;
  own: boolean;
}

export interface Minutes {
  text: string;
  lines: string[];
}

export interface Health {
  ok: boolean;
  store?: string;
  voice?: { sarvam: boolean; wispr: boolean };
  dbMs?: number;
}

/** The public passbook behind a share link. Route assumed: GET /api/p/[token] (see merge notes). */
export interface SharedPassbook {
  member: { nameHi: string; nameEn: string; nameLocal?: string | null; lang: string; savings: number; loanLeft: number; usualInstalment?: number };
  group: { name: string };
  history?: Array<{ date: string; savings: number; instalment: number; absent?: boolean; receipt?: string | null }>;
  expiresAt?: string;
}

export interface BenchEngineResult {
  engine: string;
  text: string;
  ms?: number;
  error?: string;
}

async function call<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  let r: Response;
  try {
    r = await fetch(url, { cache: 'no-store', ...init });
  } catch {
    return { ok: false, status: 0, error: 'offline', missing: false, offline: true };
  }
  const isJson = (r.headers.get('content-type') ?? '').includes('application/json');
  if (r.ok && isJson) {
    try {
      return { ok: true, data: (await r.json()) as T };
    } catch {
      return { ok: false, status: r.status, error: 'bad response', missing: false, offline: false };
    }
  }
  let error = `HTTP ${r.status}`;
  if (isJson) {
    try {
      const j = (await r.json()) as { error?: string };
      if (j.error) error = j.error;
    } catch {
      /* keep the status text */
    }
  }
  // a route that does not exist yet answers with Next's HTML not-found page, not our JSON
  const missing = (r.status === 404 || r.status === 405) && !isJson;
  return { ok: false, status: r.status, error, missing, offline: false };
}

const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const api = {
  score: () => call<Score>('/api/group/score'),
  loans: () => call<{ loans: Loan[] }>('/api/loans'),
  loan: (id: number) => call<LoanDetail>(`/api/loans/${id}`),
  decideLoan: (id: number, decision: 'approve' | 'reject', meetingId: number | null) =>
    call<{ loan: Loan; schedule?: ScheduleRow[] }>(`/api/loans/${id}/decide`, post({ decision, meetingId })),
  verify: () => call<Verify>('/api/group/verify'),
  createGroup: (body: { name: string; weeklySaving: number; pin: string; members: NewMember[]; checkerPin?: string; checkerRole?: 'president' | 'treasurer' }) => call<{ groupId: number; code: string }>('/api/groups', post(body)),
  joinGroup: (code: string, pin: string) => call<{ groupId: number }>('/api/groups/join', post({ code, pin })),
  leaveGroup: () => call<{ ok: true }>('/api/groups/join', { method: 'DELETE' }),
  addMember: (m: NewMember) => call<{ member: { id: number; nameHi: string; nameEn: string } }>('/api/members', post(m)),
  cluster: () => call<{ groups: ClusterGroup[] }>('/api/cluster'),
  share: (memberId: number) => call<{ url: string }>(`/api/members/${memberId}/share`),
  minutes: (meetingId: number, lang: 'hi' | 'en') => call<Minutes>(`/api/meetings/${meetingId}/minutes?lang=${lang}`),
  health: () => call<Health>('/api/health'),
  sharedPassbook: (token: string) => call<SharedPassbook>(`/api/p/${encodeURIComponent(token)}`),
  group: () => call<{ group: { id: number; name: string; weeklySaving: number; code?: string }; members: Array<{ id: number; rollNo: number; nameHi: string; nameEn: string; savings: number; loanLeft: number }> }>('/api/group'),
  benchTranscribe: (audio: Blob, lang: string) => {
    const fd = new FormData();
    fd.append('audio', audio, 'clip.webm');
    fd.append('lang', lang);
    return call<{ results: BenchEngineResult[] }>('/api/bench/transcribe', { method: 'POST', body: fd });
  },
  exportUrl: {
    meeting: (id: number, format: 'csv' | 'json' = 'csv') => `/api/meetings/${id}/export?format=${format}`,
    group: () => '/api/group/export?format=csv',
  },
};
