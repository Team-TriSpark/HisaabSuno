"use client";

import { useState } from "react";
import { Bi } from "@/components/Bi";
import { LockIcon } from "@/components/Icons";

const ROLE = {
  president: { hi: "प्रधान", en: "President" },
  treasurer: { hi: "कोषाध्यक्ष", en: "Treasurer" },
} as const;

/**
 * Maker-checker: the bookkeeper (maker) has entered the meeting; the president or treasurer (checker) approves the
 * close with her own 4-digit PIN. The PIN is typed on a numeric keypad and sent only to the close route.
 */
export function CheckerApproval({
  role,
  demoHint,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  role: string | null;
  demoHint: boolean;
  busy: boolean;
  error: { hi: string; en: string } | null;
  onSubmit: (pin: string) => void;
  onCancel: () => void;
}) {
  const [pin, setPin] = useState("");
  const r = ROLE[(role as keyof typeof ROLE) ?? "president"] ?? ROLE.president;
  return (
    <form
      role="alertdialog"
      aria-label="Checker approval"
      className="well well--warn"
      // .well is an unlayered `display: flex` row, which beats Tailwind's `block`; stack the parts instead
      style={{ display: "block" }}
      onSubmit={(e) => {
        e.preventDefault();
        if (/^\d{4}$/.test(pin)) onSubmit(pin);
      }}
    >
      <p className="mb-3 font-bold text-ink">
        <Bi hi={`${r.hi} मंज़ूरी दें: उनका 4 अंकों का PIN डालिए`} en={`${r.hi} / ${r.en} approves: enter her 4-digit PIN`} />
      </p>
      <input
        className="mtg-input w-full"
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
        inputMode="numeric"
        pattern="[0-9]*"
        type="password"
        autoComplete="off"
        aria-label={`${r.en} PIN`}
        autoFocus
      />
      {demoHint && (
        <p className="book-note mt-2">
          <Bi hi="डेमो: प्रधान PIN 2468" en="Demo: Pradhan PIN 2468" />
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-warn">
          <Bi hi={error.hi} en={error.en} />
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={busy || pin.length !== 4} className="btn btn-primary on-dark flex-1">
          <LockIcon /> <Bi hi="मंज़ूर करें और बंद करें" en="Approve and close" />
        </button>
        <button type="button" onClick={onCancel} className="btn btn-ghost flex-1">
          <Bi hi="रुकिए" en="Wait" />
        </button>
      </div>
    </form>
  );
}
