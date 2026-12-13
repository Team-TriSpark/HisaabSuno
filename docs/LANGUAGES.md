# Languages: what works, and the evidence

HisaabSuno understands entries, reads back, answers questions and takes loan votes in 11 languages. The screen text
is Hindi or English. Five languages are built into the parser; six are language packs (`src/lib/lang/packs/`, one
file each; how to add one: `docs/ADDING_A_LANGUAGE.md`).

| Language | Built as | Phrase bench (Sarvam, auto-detect) | Number words checked by ear | Read-back voice |
| --- | --- | --- | --- | --- |
| Hindi, English | core | 21/22, 11/12 | core tables | Bulbul v4 |
| Marathi, Bengali, Kannada | core | 10/12, 12/12, 12/12 | core tables | Bulbul v4 |
| Telugu | pack | 12/12 (12/12 at 10 dB babble) | 109 ok, 0 wrong | Bulbul v4 Kavitha |
| Gujarati | pack | 11/12 (Microsoft voice 12/12) | 0 wrong, 2 spellings dropped | Bulbul v4 Pooja |
| Punjabi | pack | 11/12 | 0 wrong, 4 spellings dropped | Bulbul v4 Harpreet |
| Tamil, Malayalam, Odia | pack | not run (Sarvam credit ran out) | partly checked | Bulbul v3 Priya |

- **11 languages, at three levels of evidence.** Measured on the 70-phrase bench: Hindi, English, Marathi, Bengali, Kannada (`docs/VOICE_ENGINES.md`). Language packs, each with its own tests and 12 bench phrases, and every number word checked by ear (Sarvam Bulbul speaks it, Saaras writes it down, the digits must match, `scripts/bench/numbers-roundtrip.mjs`): **Telugu** (phrases 12/12 clean and at 10 dB babble; numbers 109 ok, 0 wrong), **Gujarati** (phrases 11/12 clean, 12/12 Microsoft voice; numbers 0 wrong after 2 spellings were dropped), **Punjabi** (phrases 11/12; numbers 0 wrong after 4 dropped). Built and unit-tested but the voice checks were cut short when the Sarvam credit ran out: **Tamil, Malayalam, Odia** (number check partly done, phrase bench not run). Spellings that the ear check heard as a different number were removed, so those numbers make the app ask again rather than risk a wrong amount. No native speaker has reviewed any of the six packs.
- **Listening language.** The screen is only Hindi or English, and the app used to tell Sarvam `hi-IN` for every clip. Measured on 82 clips in 6 languages, that gave 62.2% fields right with 11 confidently wrong amounts (Marathi 5/12, Kannada 5/12, Telugu 3/12). Sarvam now detects the language (`unknown`): 95.1% with 1 confidently wrong (`bench/results~unknown.md`). `SARVAM_STT_LANG=request` restores the old behaviour. The browser fallback still needs a tag and uses the screen language.

All voice numbers are on synthetic speech (Sarvam Bulbul and Microsoft Edge voices). No native speaker has reviewed
the six pack languages. A spelling that the ear check heard as a different number was removed, so that number makes
the app ask again instead of risking a wrong amount. Sources: `bench/results-<code>*.md`, `bench/numbers-<code>.md`,
`bench/results~unknown.md`.
