"use client";

import { Bi } from "./Bi";
import { smsHref, smsSlip, type SlipMember, type SlipOptions } from "@/lib/smsslip";

/**
 * "SMS पर्ची": opens the bookkeeper's own SMS app with the member's balance slip typed in, in the member's language.
 * No recipient is filled in (members have no stored numbers): she picks the contact and sends from her own SIM, and
 * any keypad phone can receive it. No provider, no cost to us.
 */
export function SmsSlipButton({ member, opts, compact = false }: { member: SlipMember; opts?: SlipOptions; compact?: boolean }) {
  const text = smsSlip(member, member.lang, opts);
  return (
    <a
      href={smsHref(text)}
      className={`btn btn-ghost ${compact ? "!min-h-11 !px-3 text-sm" : "w-full !min-h-14"}`}
      title={text}
    >
      <span aria-hidden="true">✉</span> <Bi hi="SMS पर्ची भेजें" en="Send SMS slip" />
    </a>
  );
}

/** One slip button per member, for the meeting summary after close. */
export function SmsSlipList({
  members,
  groupName,
  date,
  entries,
}: {
  members: Array<SlipMember & { id: number; rollNo: number }>;
  groupName: string;
  date: string;
  /** this meeting's entries; what she paid is savings + instalment + interest + fine */
  entries: Array<{ memberId: number; savings: number; instalment: number; interest: number; fine: number }>;
}) {
  const deposits = new Map(entries.map((e) => [e.memberId, e.savings + e.instalment + e.interest + e.fine]));
  return (
    <section className="slip" aria-label="SMS slips">
      <h2 className="text-lg font-semibold">
        <Bi hi="SMS पर्ची (बिना स्मार्टफोन वालों के लिए)" en="SMS slips (for members without a smartphone)" />
      </h2>
      <ul className="mt-2 grid gap-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate">
              {m.rollNo}. <Bi hi={m.nameHi} en={m.nameEn} />
            </span>
            <SmsSlipButton member={m} opts={{ groupName, date, deposit: deposits.get(m.id) }} compact />
          </li>
        ))}
      </ul>
    </section>
  );
}
