# HisaabSuno: Round 2 build spec

This file is the build prompt. It carries forward the Round 1 Idea, Prompt and Impact (which all passed) and the
Round 2 rules. Where this file and the code disagree, fix one of them.

## 1. Product in one line
A voice-first meeting book for India's women's self-help groups (SHGs). The bookkeeper speaks each member's entry.
The app reads it back aloud with her new balance, so every member, including one who cannot read, can check her
own money before it is saved.

## 2. Users and languages
- **Bookkeeper (the only person using the phone):** a woman, usually 10th pass, on a low-cost Android phone running
  Chrome. She speaks Hindi or Hinglish with a regional accent, and mixes number styles ("paanch sau", "five
  hundred", "500").
- **Members:** 8–20 women in the room, many unable to read. They only listen to the read-back.
- **Judges and evaluators:** open it on a laptop in Chrome at `http://localhost:3000` after `docker compose up`,
  with no API keys. Every label is in Hindi with a small English line under it, so judges can follow.

## 3. Round 2 rules this build must meet (from the organisers' rules page)
- The GitHub repo is public at submission and starts with **one command: `docker compose up`**. The app is served on
  **port 3000** (`3000:3000`) and shows the app, not a default page.
- It **starts and shows its main screen with no `.env` file and no keys.** A feature that needs a key says
  "key not set". Add a `.env.example` listing every variable with placeholder values.
- At least about 300 lines of our own code, written during the hackathon. A lightly changed template does not pass.
- It is **voice-first**: end users give input by voice. One core flow works end to end; it is a prototype, not a
  full product.
- The demo video is 3 minutes or less (YouTube). The pitch deck PDF is read as text only. The live link is
  optional.

## 4. Key design decisions
1. **Voice works with zero keys.** The default speech-to-text is the browser's Web Speech API (`hi-IN`, Chrome and
   Edge). The default read-back is the browser's `speechSynthesis` with a Hindi voice. Optional: with
   `SARVAM_API_KEY` set, the server uses Sarvam speech-to-text (Saarika) and text-to-speech (Bulbul) for better
   accuracy and for Marathi and Bengali voices. Sarvam's API shapes must be checked against current docs, with URLs,
   in `docs/SARVAM_FACTS.md`.
2. **No AI touches money.** Fields are extracted by our own rule-based parser for Hindi, Hinglish and English,
   including number words. All maths (balances, totals, cash difference) is plain, unit-tested TypeScript. Code
   builds the read-back sentence from the stored values, so what she hears always matches what is saved. No LLM is
   used in Round 2.
3. **Nothing is saved without a read-back and a confirmation.**
4. **Typing is always a fallback, never the main path:** a "type the phrase" box (for judges without a mic, and for
   tests) and a number keypad after 2 voice failures.
5. **Self-contained:** Next.js (App Router, TypeScript) and SQLite in a Docker volume. No external database.

## 5. Demo data (load on first start; a "Reset demo" button restores it)
Group **"Jai Maa Durga SHG"**, weekly saving ₹100, roll order as listed.

| # | Name (Hindi) | Name (English) | Savings ₹ | Loan left ₹ | Weekly instalment ₹ | Read-back language |
|---|---|---|---|---|---|---|
| 1 | सुनीता देवी | Sunita Devi | 2,300 | 3,500 | 500 | hi |
| 2 | सुनैना कुमारी | Sunaina Kumari | 1,800 | 0 | 0 | hi |
| 3 | रेखा यादव | Rekha Yadav | 2,000 | 6,000 | 1,000 | hi |
| 4 | मीना पाटिल | Meena Patil | 1,500 | 0 | 0 | mr |
| 5 | कमला देवी | Kamla Devi | 2,600 | 2,000 | 500 | hi |
| 6 | रानी कुमारी | Rani Kumari | 900 | 0 | 0 | hi |
| 7 | शबनम बानो | Shabnam Bano | 1,700 | 4,000 | 500 | hi |
| 8 | गीता महतो | Geeta Mahato | 1,200 | 0 | 0 | bn |

Sunita and Sunaina sound alike on purpose, to show how name confusion is handled.

## 6. Core voice flow (must work end to end)
1. **Home:** group card (name, members, total savings, loans outstanding), "मीटिंग शुरू करें / Start meeting",
   a list of past meetings, and "Reset demo".
2. **Meeting screen:** members in roll order, each with a status (pending, done, absent), and the current member
   highlighted in a large card showing her savings, loan left and usual instalment. One large mic button: tap to
   speak, it stops on a pause; tap again to stop early. A live transcript shows under the button. The "type the
   phrase" box sits below.
3. **She speaks**, for example:
   - "सौ बचत पांच सौ किस्त"
   - "Sunita sau bachat paanch sau kisht"
   - "100 बचत 500 क़िस्त"
   - "Rekha aaj nahi aayi" (absent)
   - "Kamla ne 50 fine diya"
   - "Shabnam ko 5000 loan chahiye" (loan request)
   - "बचत सौ, ब्याज पैंतीस"

   Saying the member's name is optional; the highlighted member is assumed.
4. **Parse** into `{memberId, savings, instalment, interest, fine, loanRequest, absent}` plus any warnings.
5. **Entry card and read-back.** Show the fields and the projected new balances, then speak a fixed template in the
   member's language. Hindi example: "सुनीता जी, आज आपने 100 रुपये बचत और 500 रुपये किस्त जमा की। अब आपकी कुल बचत
   2,400 रुपये और बाकी लोन 3,000 रुपये है। सही है?" Only the parts that apply are spoken (no "0 rupees fine").
   Absent: "रेखा जी आज अनुपस्थित हैं। सही है?"
6. **Confirm.** After the read-back ends, the mic listens for up to 5 seconds for a confirmation: हाँ / हां / haan /
   ha / सही / sahi / ठीक है / theek hai / yes / ok / जी. ✓ and ✗ buttons always work too. On confirm, save, play a
   short tone, and move to the next pending member.
7. **Correct.** "नहीं, किस्त 400" / "nahi kisht 400" / ✗ then speaking again replaces **only the fields spoken**, then
   reads back again. Keep the correction history.
8. **Commands at any time:**
   - अगला / agla / next: skip to the next member
   - पिछला / pichhla / back: go back one member
   - मीटिंग खत्म / meeting khatam / end meeting: go to the summary
9. **Summary.** Totals for savings, instalments, interest, fines and loan requests; who was absent; and who is still
   pending (with a warning). The app asks "हाथ में कितना कैश है?" She speaks or types the amount. The app shows and
   speaks the difference ("₹100 कम है" / "₹100 ज़्यादा है" / "हिसाब बराबर है"). Expected cash = savings + instalments
   + interest + fines.
10. **Close the meeting.** Balances update: savings += savings; loan left −= instalment, never below 0. The meeting is
    then locked.
11. **Register page** (`/meetings/[id]/register`): printable, with the columns of a paper SHG book: S.No, name,
    savings this week, total savings, instalment, interest, fine, loan left, and an empty signature / thumb column.
    Totals row. Print CSS.
12. **Passbook** (`/members/[id]`): her history plus a "सुनिए / Listen" button that reads her current balances aloud.

## 7. When things go wrong (each case needs a test or a visible UI state)
- **No mic, no Web Speech (Firefox), or permission denied:** show a clear Hindi and English banner. The typing box and
  keypad keep the flow working.
- **Empty transcript or no speech:** say "आवाज़ साफ़ नहीं आई, दोबारा बोलिए" and stay on the same member. After 2
  failures in a row, open the number keypad (fields: savings, instalment, interest, fine, loan request, absent).
- **Number words.** The parser handles:
  - digits, with or without commas;
  - English number words;
  - Hindi number words in Devanagari and in roman letters: 0–99 (each is irregular, so use a full table), सौ /
    sau, हज़ार / hazaar / hajar, लाख / lakh;
  - fractions: डेढ़ / dedh (1.5×), ढाई / dhai (2.5×), साढ़े / saadhe (+0.5), पौने / paune (−0.25);
  - compounds: "पांच सौ बीस" = 520, "ढाई हज़ार" = 2500, "साढ़े तीन सौ" = 350, "पौने दो हज़ार" = 1750,
    "1 हज़ार 200" = 1200.

  Normalise nukta and chandrabindu variants (क़िस्त / किस्त, हज़ार / हजार, हाँ / हां).
- **Category keywords:**
  - savings: बचत / bachat / saving(s)
  - instalment: किस्त / क़िस्त / किश्त / kisht / kist / installment / instalment / EMI / ईएमआई
  - interest: ब्याज / byaj / byaaj / सूद / sood / interest
  - fine: फाइन / fine / जुर्माना / jurmana / दंड / penalty
  - loan request: लोन / loan / कर्ज़ / karz / ऋण, together with चाहिए / chahiye / लेना / mangta / मांग
  - absent: absent / एब्सेंट / नहीं आई / nahi aayi / गैरहाज़िर / अनुपस्थित

  A number pairs with the keyword next to it, in either order ("100 बचत" or "बचत 100").
- **Amount with no category** ("500 दिए"): if she has a loan, ask "किस्त है या बचत?" with two buttons. Otherwise
  treat it as savings.
- **Warnings** (shown in orange and spoken before "सही है?"):
  - the instalment differs from her usual one ("आम तौर पर 500 होता है");
  - the instalment is more than her loan left;
  - savings ≠ the weekly amount;
  - an instalment, but she has no loan;
  - the member is already entered in this meeting;
  - any single amount over ₹50,000 asks for confirmation.
- **Names.** Match the spoken name against Hindi and English roster names after normalising. If two names score
  close (Sunita / Sunaina), ask "सुनीता या सुनैना?" with two buttons. A name that is not in the roster is ignored,
  and the highlighted member is used, with a warning.
- **Several members in one phrase:** use only the highlighted member's values and ask her to repeat one member at a
  time.
- **Sarvam key set but the call fails:** fall back to the browser engines and show a small "Sarvam unavailable, using
  browser voice" note. Never block the meeting.

## 8. Out of scope for Round 2 (Round 3 backlog)
- Offline queue and sync
- Stored audio
- WhatsApp voice notes
- Field-worker dashboard for many groups
- LokOS export
- Multiple groups and logins
- LLM-written meeting minutes
- Loan approval voting

## 9. Quality bar (a product, not a demo)
- **Design:** mobile-first, max width about 480 px centred on desktop, large touch targets (at least 56 px for the mic and ✓ / ✗).
- **Look:** a warm, distinctive palette rather than generic purple: deep green for confirmed, turmeric or orange for
  warnings, on a cream background.
- **Fonts:** bundled through npm (Noto Sans Devanagari or Mukta), with no network fetch at runtime.
- **Accessibility:** status changes are also spoken or announced (`aria-live`).
- **Tests:** unit tests for the parser (at least 60 phrases, Devanagari and roman), the ledger, read-back
  templates and warnings, plus an end-to-end API test of a full meeting.
- **Docs:** the README has a 60-second judge walkthrough, an architecture diagram, and a "what works without keys"
  table.
