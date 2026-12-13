import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/rozha-one/400.css";
import "@fontsource/hind/400.css";
import "@fontsource/hind/500.css";
import "@fontsource/hind/600.css";
import "./about.css";
import { LogoMark } from "@/components/Icons";
import { RadioHero } from "@/components/about/RadioHero";

export const metadata: Metadata = {
  title: "HisaabSuno: the SHG meeting book you can hear",
  description:
    "The bookkeeper speaks each entry. Every member hears her own entry and balance read back in her language, and only a spoken yes saves it. For India's self-help groups.",
};

/** Where a mission, NGO or bank writes to start a pilot. The pilot links show only when this is set. */
const PILOT_EMAIL = process.env.HISAABSUNO_PILOT_EMAIL?.trim() || "";
const PILOT_HREF = PILOT_EMAIL ? `mailto:${PILOT_EMAIL}?subject=${encodeURIComponent("HisaabSuno pilot")}` : "";

const PROGRAMME = [
  { t: "4:00", hi: "बहीखाता खुला", en: "The book opens", d: "One big button on a shared Android phone. No typing, no menus." },
  { t: "4:02", hi: "“सौ बचत, पाँच सौ किस्त”", en: "She says it", d: "Savings, instalment and a loan request from one sentence. Hindi, Kannada and English mixed in one breath is fine." },
  { t: "4:02", hi: "पढ़कर सुनाया", en: "It reads back", d: "Each amount and the new balance, in the member's own language. An odd amount or two similar names: it asks, never guesses." },
  { t: "4:03", hi: "“हाँ”", en: "Only a yes writes", d: "Nothing reaches the book without it. “नहीं, बचत दो सौ” fixes just that amount and reads it back again." },
  { t: "4:30", hi: "कैश मिलाया", en: "Cash is counted", d: "The bookkeeper says the cash in hand; any gap with the book is shown and spoken before anyone leaves." },
  { t: "4:35", hi: "बही सील", en: "The book is sealed", d: "Every entry hash-chained, so a later change shows. Minutes, a printable register, each member's passbook on WhatsApp, and a sheet in LokOS screen order." },
];

const PANCHSUTRA = [
  { name: "Meets every week", v: 20 },
  { name: "Saves every week", v: 19 },
  { name: "Lends to members", v: 20 },
  { name: "Repays on time", v: 14, weak: true },
  { name: "Books up to date", v: 17 },
];

function Arrow({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function AboutPage() {
  return (
    <div className="ab">
      <header className="ab-nav">
        <Link href="/about" className="ab-brand" aria-label="HisaabSuno">
          <LogoMark size={40} />
          <span>
            Hisaab<b>Suno</b>
          </span>
        </Link>
        <nav aria-label="Sections">
          <a href="#meeting">The problem</a>
          <a href="#programme">The meeting</a>
          <a href="#studio">How it&apos;s built</a>
          <a href="#missions">For missions &amp; banks</a>
        </nav>
        <Link href="/" className="ab-btn ab-btn-quiet">
          Start a demo meeting
        </Link>
      </header>

      <main>
        {/* hero: the radio is the demo */}
        <section className="ab-hero" aria-labelledby="ab-h1">
          <h1 id="ab-h1" className="ab-hero-head">
            <span lang="hi">हिसाब सुनो</span>
            <span className="ab-h1-en">The meeting book every member can hear.</span>
          </h1>
          <RadioHero />
          <div className="ab-hero-rest">
            <p className="ab-lede">
              At the weekly self-help group meeting, the bookkeeper speaks each entry. Each woman hears her own savings and loan read back in her language, and only her
              <span lang="hi"> “हाँ” </span>
              writes it in the book.
            </p>
            <div className="ab-actions">
              <Link href="/" className="ab-btn">
                Start a demo meeting
                <Arrow />
              </Link>
              <a href="#programme" className="ab-link">
                See a meeting, minute by minute
              </a>
            </div>
            <p className="ab-hero-note">Free, nothing to install: your own demo group opens in Chrome. Works offline.</p>
          </div>
        </section>

        <div className="ab-after">
          {/* studio log: the measured evidence, straight after the set */}
          <section className="ab-log" aria-labelledby="ab-log-h">
            <h2 id="ab-log-h">
              Studio log
              <small>measured on our build</small>
            </h2>
            <dl>
              <div>
                <dt>0</dt>
                <dd>
                  <b>invented amounts</b> in a 2,000-phrase fuzz test, plus 340+ real off-script phrasings.
                </dd>
              </div>
              <div>
                <dt>2,689</dt>
                <dd>
                  <b>automated tests</b> pass on every change.
                </dd>
              </div>
              <div>
                <dt>97.1%</dt>
                <dd>
                  <b>of amounts heard right</b> by Sarvam on 70 synthetic clips, against 54.3% for free Whisper. Real voices next.
                </dd>
              </div>
            </dl>
          </section>

          {/* the meeting */}
          <section id="meeting" className="ab-meeting" aria-labelledby="ab-meeting-h">
            <figure className="ab-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/about/shg-meeting.jpg"
                alt="About thirty women sit in a circle on tarpaulin sheets in a whitewashed hall for a self-help group meeting; one holds a notebook."
                width={1600}
                height={1068}
                loading="lazy"
              />
              <figcaption>
                A self-help group meeting in Maharashtra, larger than the usual ten to fifteen members. Photo: Pallavi Sankhe,{" "}
                <a href="https://commons.wikimedia.org/wiki/File:SHG_meeting.jpg">Wikimedia Commons</a>, CC BY-SA 4.0.
              </figcaption>
            </figure>
            <div className="ab-meeting-copy">
              <h2 id="ab-meeting-h">Fifteen women hand over their savings. One of them writes it down.</h2>
              <p>
                Every week, across 90.9 lakh groups (PIB, 2025), cash changes hands on a floor like this one. The bookkeeper counts notes and writes every line at once. Most members cannot read
                what she wrote about their money, so a mistake surfaces weeks later as an argument, and the book a bank grades the group on is late or wrong.
              </p>
            </div>
            <dl className="ab-facts">
              <div>
                <dt>40%</dt>
                <dd>of SHG books in an audit of 214 groups did not balance (EDA-APMAS, 2006).</dd>
              </div>
              <div>
                <dt>Only 54%</dt>
                <dd>of groups had a bookkeeper at all, in the government&apos;s own evaluation of 4,742 groups (3ie, 2020).</dd>
              </div>
              <div>
                <dt>₹3.7 lakh</dt>
                <dd>average bank loan per group, decided by the book: ₹2.08 lakh crore lent to 55.6 lakh groups in FY 2024-25 (Lok Sabha AU3451).</dd>
              </div>
            </dl>
          </section>

          {/* programme */}
          <section id="programme" className="ab-programme" aria-labelledby="ab-prog-h">
            <div className="ab-sheet">
              <div className="ab-sheet-head">
                <h2 id="ab-prog-h">
                  <span lang="hi">आज का कार्यक्रम</span>
                  <small>Today&apos;s programme · Jai Maa Durga SHG, weekly meeting</small>
                </h2>
                <p>Every minute is something the app does today.</p>
              </div>
              <ol className="ab-schedule">
                {PROGRAMME.map((p, i) => (
                  <li key={i}>
                    <time>{p.t}</time>
                    <h3>
                      <span lang="hi">{p.hi}</span>
                      <em>{p.en}</em>
                    </h3>
                    <p>{p.d}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* bank-ready */}
          <section id="bank" className="ab-bank" aria-labelledby="ab-bank-h">
            <div className="ab-bank-copy">
              <h2 id="ab-bank-h">From a notebook to a book a bank can grade.</h2>
              <p>
                Banks grade a group on five tests, the Panchsutra, before they lend. HisaabSuno scores them from the last twelve meetings, gives a grade, and reads aloud the one thing to fix
                first.
              </p>
              <ul className="ab-also">
                <li>
                  <b>Loans, voted by voice.</b> A request said in the meeting goes to a spoken vote; approval writes the schedule.
                </li>
                <li>
                  <b>A visit list for the CRP.</b> The community resource person sees her 10 to 30 groups, the ones that need her first, with the reasons.
                </li>
                <li>
                  <b>Feeds LokOS.</b> A sheet in the order of the government&apos;s LokOS screens, so the village organisation&apos;s e-bookkeeper copies instead of guessing.
                </li>
              </ul>
            </div>
            <figure className="ab-meter" aria-labelledby="ab-meter-cap">
              <div className="ab-meter-face">
                <svg viewBox="0 0 300 170" role="img" aria-label="Score 90 out of 100, grade A">
                  <path className="ab-meter-arc" d="M30 150 A120 120 0 0 1 270 150" />
                  {Array.from({ length: 21 }, (_, i) => {
                    const a = Math.PI - (Math.PI * i) / 20;
                    const r1 = 120;
                    const r2 = i % 5 === 0 ? 100 : 110;
                    return (
                      <line
                        key={i}
                        className={`ab-meter-tick${i >= 16 ? " is-good" : ""}${i % 5 === 0 ? " is-major" : ""}`}
                        x1={150 + r1 * Math.cos(a)}
                        y1={150 - r1 * Math.sin(a)}
                        x2={150 + r2 * Math.cos(a)}
                        y2={150 - r2 * Math.sin(a)}
                      />
                    );
                  })}
                  <text x="40" y="168" className="ab-meter-n">0</text>
                  <text x="150" y="20" className="ab-meter-n" textAnchor="middle">50</text>
                  <text x="252" y="168" className="ab-meter-n">100</text>
                  <line className="ab-needle" x1="150" y1="150" x2={150 + 112 * Math.cos(Math.PI * 0.1)} y2={150 - 112 * Math.sin(Math.PI * 0.1)} />
                  <circle className="ab-meter-hub" cx="150" cy="150" r="8" />
                </svg>
                <div className="ab-meter-read">
                  <strong>90</strong>
                  <span>Grade A · ready for a bank loan</span>
                </div>
              </div>
              <ul className="ab-bars">
                {PANCHSUTRA.map((p) => (
                  <li key={p.name} className={p.weak ? "is-weak" : undefined}>
                    <span>{p.name}</span>
                    <i style={{ ["--v" as string]: `${(p.v / 20) * 100}%` }} />
                    <b>{p.v}/20</b>
                  </li>
                ))}
              </ul>
              <figcaption id="ab-meter-cap">
                The demo group&apos;s score. Read aloud: <q>14 instalments came late. Remind members of the due date.</q>
              </figcaption>
            </figure>
          </section>

          {/* studio */}
          <section id="studio" className="ab-studio" aria-labelledby="ab-studio-h">
            <div className="ab-studio-head">
              <h2 id="ab-studio-h">AI only turns speech into text. Tested code handles the money.</h2>
              <p className="ab-offline">
                <b>No network?</b> It still works: the parser runs in the browser and saves queue on the phone.
              </p>
            </div>
            <ol className="ab-chain" aria-label="From voice to the book">
              <li className="is-ai">
                <b>Her voice</b>
                <span>at the meeting</span>
              </li>
              <li className="is-ai">
                <b>Speech to text</b>
                <span>Wispr, then Sarvam, then the browser, then typing; each with a timeout</span>
              </li>
              <li className="ab-wall">
                <strong>AI stops here</strong>
              </li>
              <li>
                <b>Our parser</b>
                <span>
                  “dedh sau” → ₹150, <span lang="kn">ಐನೂರು</span> → ₹500
                </span>
              </li>
              <li>
                <b>Read-back</b>
                <span>in her language</span>
              </li>
              <li>
                <b lang="hi">“हाँ”</b>
                <span>or a fix</span>
              </li>
              <li className="is-end">
                <b>Sealed book</b>
                <span>hash-chained, so a later change shows</span>
              </li>
            </ol>
          </section>

          {/* static */}
          <section className="ab-static" aria-labelledby="ab-static-h">
            <h2 id="ab-static-h">Static on the line: what we don&apos;t know yet.</h2>
            <ul>
              <li>How accurate it is with real voices in a noisy meeting. Our benchmark used synthetic clips.</li>
              <li>How bookkeepers and members react. We have no field users yet.</li>
              <li>Whether missions or banks will pay ₹250 a group.</li>
              <li>How well Wispr handles Hindi and Kannada, and whether native speakers approve our Kannada, Marathi and Bengali wording.</li>
            </ul>
            <p>We find out in an eight-week pilot in one cluster, with two weeks of the paper book first as the baseline.</p>
          </section>

          {/* listener letter */}
          <section className="ab-letter-wrap" aria-labelledby="ab-letter-h">
            <h2 id="ab-letter-h" className="ab-sr">
              What members said when the book spoke
            </h2>
            <figure className="ab-letter">
              <blockquote>
                <p>We are illiterate people. We don&apos;t know what goes on. But when it speaks, we can know.</p>
              </blockquote>
              <figcaption>
                A self-help group member in a Microsoft Research India field trial of a book that read entries aloud (Ratan et al., ICTD 2010). Recording errors fell from 5.6% to 2.4%.
                <span>Not our users: published evidence for the same mechanism. Our own pilot comes next.</span>
              </figcaption>
            </figure>
          </section>

          {/* missions */}
          <section id="missions" className="ab-missions" aria-labelledby="ab-missions-h">
            <div className="ab-missions-copy">
              <h2 id="ab-missions-h">For state missions, NGOs and banks.</h2>
              <p>
                HisaabSuno runs through the people who already visit every group. One community resource person (CRP) covers about 23 groups, so a block is about 57 CRPs. It sends the books
                into LokOS instead of replacing it.
              </p>
              <dl className="ab-price">
                <div>
                  <dt>₹250</dt>
                  <dd>target price per group, per year. Kerala groups already pay ₹375 a year for audits.</dd>
                </div>
                <div>
                  <dt>₹6–12</dt>
                  <dd>our running cost per group, per month: browser voice first, Sarvam as fallback.</dd>
                </div>
              </dl>
              {PILOT_HREF && (
                <p className="ab-pilot">
                  <a href={PILOT_HREF} className="ab-btn ab-btn-ink">
                    Run a pilot in your cluster
                    <Arrow />
                  </a>
                  <span>{PILOT_EMAIL}</span>
                </p>
              )}
              <p className="ab-fine">Ratios from the PIB LokOS factsheet, July 2026. Prices and reach are targets to test in a pilot, not forecasts.</p>
            </div>
            <figure className="ab-rings" aria-labelledby="ab-rings-cap">
              <svg viewBox="0 0 420 420" role="img" aria-label="Reach, if the pilot works: 274 groups in one cluster, 1,300 groups in one block in year one, 36,000 groups in year three">
                <circle cx="210" cy="210" r="196" className="ring r3" />
                <circle cx="210" cy="210" r="128" className="ring r2" />
                <circle cx="210" cy="210" r="74" className="ring r1" />
                <circle cx="210" cy="210" r="9" className="mast" />
                <text x="210" y="172" textAnchor="middle" className="rn">274</text>
                <text x="210" y="190" textAnchor="middle" className="rl">pilot · one cluster</text>
                <text x="210" y="112" textAnchor="middle" className="rn">1,300</text>
                <text x="210" y="130" textAnchor="middle" className="rl">year 1 · one block</text>
                <text x="210" y="52" textAnchor="middle" className="rn rn-big">36,000</text>
                <text x="210" y="71" textAnchor="middle" className="rl">year 3 · 10% of Karnataka</text>
              </svg>
              <figcaption id="ab-rings-cap">Reach, if the pilot works. NABARD&apos;s e-Shakti already digitised about 32% of Karnataka&apos;s groups.</figcaption>
            </figure>
          </section>

          {/* phone only: the one action stays in reach after the hero */}
          <div className="ab-dock">
            <Link href="/" className="ab-btn">
              Start a demo meeting
              <Arrow />
            </Link>
          </div>
        </div>

        {/* close */}
        <section className="ab-close" aria-labelledby="ab-close-h">
          <h2 id="ab-close-h">
            For years, one woman wrote the book.
            <span>Now all fifteen can hear it.</span>
          </h2>
          <Link href="/" className="ab-btn ab-btn-lg">
            Start a demo meeting
            <Arrow size={20} />
          </Link>
          {PILOT_HREF && (
            <a href={PILOT_HREF} className="ab-link">
              Or write to us about a pilot
            </a>
          )}
        </section>
      </main>

      <footer className="ab-foot">
        <div className="ab-brand">
          <LogoMark size={32} />
          <span lang="hi">हिसाब सुनो, फिर हाँ बोलो</span>
        </div>
        <p>Team TriSpark: Pratyush Mishra, Anushika Chauhan, Dhruv Sharma. Built for Scaler × Wispr Flow “India Runs on Voice”.</p>
        <p className="ab-fine">
          Sources: PIB (Aug 2025, Jul 2026); EDA Rural Systems and APMAS (2006); 3ie IE128 (2020); NABARD; Lok Sabha AU3451; Kerala KAASS (2025); Ratan et al., ICTD 2010.
        </p>
      </footer>
    </div>
  );
}
