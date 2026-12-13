# Adding a language

A language is one **pack file**. The parser, the read-back, the pickers and the bench all read the registered packs,
so you do not touch any shared file. Telugu (`te`) was added this way and is the model to copy.

No model is involved anywhere: a pack is word tables and sentence templates. Keep it that way.

## What you add

| # | File | What it is |
| --- | --- | --- |
| 1 | `src/lib/lang/packs/<code>.ts` | the pack: script, numbers, words, sentences, voice. Copy `te.ts`. |
| 2 | `src/lib/lang/packs/index.ts` | your slot: replace the two `// slot: <code>` comments. Nothing else in this file. |
| 3 | `scripts/bench/phrases-<code>.json` | 12 reference phrases. Copy `phrases-te.json`. |
| 4 | `tests/lang-<code>.test.ts` | your language's tests. Copy `tests/lang-te.test.ts`. |
| 5 | `bench/transcripts/sarvam-<code>*.json`, `bench/results-<code>*.json` and `.md` | written by the bench runs in step 7. Commit them. |

**Do not edit anything else.** Not `types.ts` (your code is already in `PackLang`), not the parser, lexicon, read-back,
`tests/lang-packs.test.ts`, `README.md` or `docs/`. Other people are adding other languages at the same time; files
outside this list are how branches collide. If the plumbing cannot express something your language needs, stop and
report it (see "When the pack cannot say it").

## The one rule for every table

A spelling that is **missing** only makes the app ask again. A spelling with the **wrong value or meaning** puts a
wrong amount in front of a member. When you are not sure of a word, leave it out and say so in your report.

## Facts per language

| Code | Language | `bcp47` | `browserTag` | Script block (`range`) | `v4Speaker` | `edgeVoice` |
| --- | --- | --- | --- | --- | --- | --- |
| `te` | Telugu | `te-IN` | | `[0x0c00, 0x0c7f]` | `kavitha_te_conversation` | `te-IN-ShrutiNeural` |
| `ta` | Tamil | `ta-IN` | | `[0x0b80, 0x0bff]` | leave out | `ta-IN-PallaviNeural` |
| `ml` | Malayalam | `ml-IN` | | `[0x0d00, 0x0d7f]` | leave out | `ml-IN-SobhanaNeural` |
| `gu` | Gujarati | `gu-IN` | | `[0x0a80, 0x0aff]` | `pooja_gu_conversational` | `gu-IN-DhwaniNeural` |
| `pa` | Punjabi (Gurmukhi) | `pa-IN` | | `[0x0a00, 0x0a7f]` | `harpreet_pa_narration` | leave out |
| `od` | Odia | `od-IN` | `or-IN` | `[0x0b00, 0x0b7f]` | leave out | leave out |

- `v4Speaker`: Sarvam's `bulbul:v4-flash` voice (names checked against the API's own list on 2026-12-13). Tamil has
  only male v4 voices; Malayalam and Odia have none. Leave the field out and `bulbul:v3` speaker `priya` speaks: it
  supports all eleven languages. The plan always ends on v3, so a refused v4 voice still speaks.
- `edgeVoice`: Microsoft Edge neural voice for the second bench voice set. Edge has no Punjabi or Odia voice (checked
  with `edge-tts` 7.4.2 on 2026-12-13): leave the field out of the phrases file and that set is skipped.
- Odia is `od-IN` for Sarvam and `or-IN` for browsers: that is what `browserTag` is for. No other language needs it.
- Speech-to-text (`saaras:v4`) supports all eleven.
- Digits: the ten native digits are the code points `range[0] + 0x66` to `range[0] + 0x6f`, zero first. Build the
  string from those code points if you cannot type them; the gate checks the order.

## Steps

### 1. Copy the pack

Copy `src/lib/lang/packs/te.ts` to `src/lib/lang/packs/<code>.ts`. Rename the export (`export const ta: LangPack`),
then replace every Telugu value. The field comments in `src/lib/lang/pack.ts` say what each one is for.

The pack may import **only** from `../pack` (types from anywhere). The parser imports the packs, so a pack that
imports the parser back is a cycle.

### 2. Script

`script.range` and `script.digits` from the table above. `script.normalize` is optional: one function applied to both
your tables and the input, for spellings speech-to-text writes two ways. Default is Unicode NFC, which is enough for
Telugu. Likely needs:

- Punjabi: tippi `ੰ` and bindi `ਂ` both mark a nasal; addak `ੱ` doubles the next letter and is often dropped.
  Fold what you can defend, for example `s.normalize('NFC').replace(/ੰ/g, 'ਂ')`.
- Odia, Punjabi, Gujarati: the nukta (dot below). Dropping it, as the Bengali rule does, is usually right:
  `s.normalize('NFD').replace(/଼/g, '').normalize('NFC')` (Odia; the nukta is at `range[0] + 0x3c`).
- Malayalam: chillu letters (`U+0D7A` to `U+0D7F`) against consonant plus virama. List both spellings in the tables
  first; fold only if the bench shows Saaras mixes them.

### 3. Numbers

- `table`: every value 0 to 99. Three ways to get there, pick by how the language works:
  - **Two words, tens then unit** ("twenty five"; Telugu `ఇరవై ఐదు`): list 0 to 20 and the tens, set
    `tensThenUnit: true`, and add the one-word spellings with `joinTensUnits(TENS, UNITS)` as `te.ts` does.
  - **One irregular word each** (Hindi-like: Gujarati, Punjabi, Odia): write out all 100 rows, as `HINDI_TABLE` in
    `src/lib/parse/numbers.ts` does. Leave `tensThenUnit` off.
  - **One word built by a rule** (Kannada-like joining with sandhi; Tamil and Malayalam are of this kind): write a
    small builder inside your pack, as `buildKannada()` in `src/lib/parse/numbers-indic.ts` does, or pass your own
    join function as the third argument of `joinTensUnits`. Test the irregular ones by hand.
  - A value you cannot spell with confidence goes in `missing: [..]` with a comment saying why. The gate fails on a
    silent gap.
- `multipliers`: the words for 100, 1000, 100000 and 10000000, with the forms used after a number ("five hundreds")
  and before one ("hundred and fifty"). 100 and 1000 are required.
- `hundreds`: "n hundred" written as one word (Telugu `ఐదొందలు` = 500). May be `[]`.
- `fractions`: half-number words that stand alone, 0.5, 1.5, 2.5 and so on ("one and a half thousand"). May be `[]`.
- `modifiers`: only if the language has words like Hindi `साढ़े` (+½ of the next number), `पौने` (−¼), `सवा` (+¼).

Digits need nothing: Saaras often returns `500`, and the parser already reads digits in ASCII and in your script.

### 4. Words

Each list is one string of single words separated by spaces. Give every spelling speech-to-text may write, including
case endings ("savings", "to savings", "as savings"). A list matches whole tokens, so a two-word phrase cannot be an
entry: give the joined spelling or the one word that carries the meaning.

The gate enforces, through the real parser:

- every list is non-empty and every word is one token in your script;
- no word is a number word;
- no word is in two lists with different meanings (`savings`, `instalment`, `interest`, `fine`, `loan`, `request`,
  `confirm`, `reject`, `next`, `back`, `endVerbs`, `absent` are pairwise disjoint), and none of them is a stopword;
- every `negation` word is also in `reject`;
- every money word files `700` under its own heading, every `confirm` word confirms, every `reject` word rejects,
  every `next` / `back` / `endVerbs` word is that command, every `absent` word marks absent, every loan word needs a
  request word. These run on the shared word lists, so they also fail if another language already uses the word for
  something else;
- stopwords and bare keywords never become an amount or match a member.

`stop` matters more than it looks. The first word of a phrase that is not in any list is taken for a name that is
not in the roster (an "unknown name" warning). Put the everyday words there: rupees, today, now, paid, gave,
deposited, and, also, only, total, honorifics, "she", "they".

`home` holds the home-screen words ("start the meeting", "passbook", "how much", "who"). Fill every key.

### 5. Sentences

`readback`, `answers`, `vote`: natural, polite sentences in your script only, no Latin letters. Use
`firstNameIn(m, RANGE)` for the name, as `te.ts` does: it uses her local-script name, or shifts her Devanagari name
into your script. All thirteen `warnings` are required. The words in `readback.savings`, `.instalment`, `.interest`,
`.fine` must be words from your own `words` lists: the app must understand what it says.

`hints`: five to fifteen key words in their usual spelling, sent to the speech engine as recognition hints.

`status: 'synthetic-only'` unless a native speaker has reviewed the whole pack. Do not change this to look better.

### 6. Register, phrases, tests

1. `src/lib/lang/packs/index.ts`: replace `// slot: <code>` near the top with `import { <code> } from './<code>';`
   and the `// slot: <code>` inside the list with `<code>,`. Leave every `// --` line and every other slot alone:
   they are what lets git merge several languages without a conflict.
2. `scripts/bench/phrases-<code>.json`: copy `phrases-te.json`. Keep the twelve situations (savings and instalment;
   with her name; reversed order; with the rupee word; interest; fine with "paid"; one and a half thousand; two
   thousand; three fields; absent; loan request; past tense with the honorific), ids `<code>-01` to `<code>-12`,
   `"lang": "<code>"`, `"current": 9`, `"memberId": 9`. Member 9 of the demo roster is Lakshmi (`लक्ष्मी`): write her
   name in your script. Set `edgeVoice` from the table, or leave the key out.
3. `tests/lang-<code>.test.ts`: copy `tests/lang-te.test.ts` and replace the words. Keep every block: numbers (0 to
   20, a spread of 21 to 99 including the irregular ones, hundreds, thousands, lakh, halves, native digits), entries,
   absent, loan request, junk, yes/no, commands, names, home commands, vote, read-back.

### 7. Gates and bench

```
npx tsc --noEmit
npm run lint
npx vitest run                      # tests/lang-packs.test.ts is the gate for every pack; yours runs with it
npm run build
```

`tests/lang-packs.test.ts` picks your pack up by itself. A failure names the pack and the word: fix the pack, never
the test. It cannot know whether a number word has the right value; your own test file and the bench do that.

Then the bench (costs a few rupees of Sarvam credit: 12 short clips). `SARVAM_API_KEY` goes in `.env` at the repo
root. `.env` is git-ignored; never print it or commit it.

```
node scripts/bench/run.mjs --engines none --lang <code>            # parser on the reference text: must be 12 of 12
node scripts/bench/make-audio.mjs --lang <code>                    # Sarvam Bulbul speaks the 12 phrases
node scripts/bench/run.mjs --engines sarvam --lang <code>          # clean
node scripts/bench/make-noisy.mjs --snr 10 --lang <code>           # babble 10 dB under the speech (needs ffmpeg)
node scripts/bench/run.mjs --engines sarvam --lang <code> --audio bench/audio-noisy10
python scripts/bench/make-audio-edge.py --lang <code>              # second voice vendor; skipped if no edgeVoice
node scripts/bench/run.mjs --engines sarvam --lang <code> --audio bench/audio-edge
```

Each run prints `fields=` (field accuracy: the parser read exactly the expected member and amounts) and
`confidentWrong=` (a wrong amount that did not ask back). **Confident wrong must be 0.** Results go to
`bench/results-<code>.md`, `bench/results-<code>@audio-noisy10.md` and so on.

When a clip misses, open `bench/transcripts/sarvam-<code>.json`: it shows the spelling Saaras actually writes. That
file is the nearest thing to a native-spelling check we have. If Saaras writes a word your tables lack, add that
spelling (only if it is the same word), re-run with `--cached` to score without paying again, and note the fix in
your report. Do not add a spelling just to make a clip pass if it means something else.

With only your twelve clips in `bench/audio`, the babble is made of your own language's other clips. That is harder
than mixed-language babble; say so next to the number.

## Commit

Commit the files in "What you add" and nothing else. Not `bench/audio*` (git-ignored), not `.env`.

## Report

- Field accuracy and confident-wrong for clean, noisy 10 dB and (if it ran) the Edge voice set.
- Every spelling the transcripts made you add or change.
- Words and number spellings you left out because you were not sure, and anything in `missing`.
- Anything the pack could not express.
- Test count after your change.

The README and the language claims are updated by whoever merges, from these reports. Label to use until a native
speaker has reviewed the pack: "synthetic voices only, no native review yet".

## When the pack cannot say it

Known limits of the plumbing. Do not work around them by editing shared files; report them.

- **Names in a script that does not mark voicing (Tamil).** A spoken name is matched to the roster by shifting it
  into the Devanagari block and comparing sounds. Tamil writes क/ग and त/द with one letter, so a Tamil-script
  `கீதா` does not match a member stored only as `गीता`. A member added with a Tamil-script name matches (both sides
  shift the same way). Test it and report what you see.
- **"Did not come" as two words.** Put one-word markers in `absent` and multi-word ones in `absentPhrases` (e.g. `['આવ્યા નથી', 'ਗੈਰ ਹਾਜ਼ਰ']`); the words must come in that order.
  "नहीं आई" is special-cased in the parser.
- **The meeting listens in the screen language.** The meeting screen sends `hi-IN` (or `en-IN`) to the speech
  engine whatever the member's language is. A pack makes the language parse and read back; it does not change what
  the microphone is told to expect. This is a product decision outside a pack.
- **Fonts.** Devanagari, Bengali and Kannada fonts are bundled. A pack language is drawn with the device's own font.

## Check every number word by ear (required)

The pack tests cannot catch a well-formed word with the wrong value (500 written as 600). Run:

    node scripts/bench/numbers-roundtrip.mjs --lang <code>

Sarvam Bulbul speaks each spelling and Saaras writes it down; the digits must equal the pack value. It must end with
**0 WRONG**: fix or delete each WRONG spelling and list the number in `numbers.missing` (the app then asks again).
`unverified` means Saaras wrote words, which proves nothing either way.

**Budget it.** About 110 clips per language with the first spelling, 130-200 with `--all-spellings`. Run one language
at a time: on 13 Dec five agents running it in parallel hit Sarvam's rate limit (429) and then used up the account's
credit (402), which also took the live app's voice down. Check the credit first.
