import Link from "next/link";
import { Bi, Rupees } from "@/components/Bi";
import { ResetDemoButton, StartMeetingButton } from "@/components/HomeActions";
import { FirstVisitIntro, IntroLink } from "@/components/home/FirstVisitIntro";
import { HomeVoice } from "@/components/home/HomeVoice";
import { GroupIcon, LoanIcon, PassbookIcon, RegisterIcon, ScoreIcon, VisitIcon } from "@/components/Icons";
import { Shell } from "@/components/Shell";
import { Tour } from "@/components/Tour";
import { VoiceEngineChip } from "@/components/VoiceEngineChip";
import { scoped } from "@/lib/scope";
import { homeOverview } from "@/lib/service";

export const dynamic = "force-dynamic";

function dateLabel(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Home: one job, open the meeting. The group's card, the one big mic action, six big picture tiles for
 * everything else, and one mic that takes spoken commands.
 */
export default async function Home() {
  const { db, groupId } = await scoped();
  const h = homeOverview(db, groupId);
  const lastClosed = h.pastMeetings[0];
  const tiles = [
    { href: "/members", icon: <PassbookIcon />, hi: "पासबुक", en: "Passbook", tone: "green" },
    { href: "/meetings", icon: <RegisterIcon />, hi: "रजिस्टर", en: "Register", tone: "green" },
    { href: "/score", icon: <ScoreIcon />, hi: "स्कोर", en: "Score", tone: "turmeric" },
    { href: "/loans", icon: <LoanIcon />, hi: "लोन", en: "Loans", tone: "turmeric" },
    { href: "/group", icon: <GroupIcon />, hi: "समूह", en: "Group", tone: "green" },
    { href: "/cluster", icon: <VisitIcon />, hi: "सीआरपी व्यू", en: "CRP view", tone: "ink" },
  ];
  return (
    <Shell wide>
      <div className="home">
        <div className="home-main">
          <section className="book-head home-card" aria-label="Group">
            <h1 className="book-title">{h.group.name}</h1>
            <Bi hi="स्वयं सहायता समूह" en="Self-help group" className="book-sub" />
            <dl className="mtg-balances figures" data-tour="h-totals">
              <div>
                <dt>
                  <Bi hi="सदस्य" en="Members" />
                </dt>
                <dd className="tabular-nums">{h.members.length}</dd>
              </div>
              <div>
                <dt>
                  <Bi hi="कुल बचत" en="Total savings" />
                </dt>
                <dd className="text-green-deep">
                  <Rupees n={h.afterToday?.totalSavings ?? h.totalSavings} />
                </dd>
              </div>
              <div>
                <dt>
                  <Bi hi="बाकी लोन" en="Loans out" />
                </dt>
                <dd className="text-warn">
                  <Rupees n={h.afterToday?.loansOutstanding ?? h.loansOutstanding} />
                </dd>
              </div>
            </dl>
            {h.afterToday && (h.afterToday.totalSavings !== h.totalSavings || h.afterToday.loansOutstanding !== h.loansOutstanding) && (
              <p className="book-note">
                <Bi
                  hi={<>आज की खुली मीटिंग की एंट्री जोड़कर। मीटिंग बंद होने पर पक्की होंगी।</>}
                  en={<>Includes today&apos;s open meeting. The entries become final when the meeting is closed.</>}
                />
              </p>
            )}
            <p className="book-note demo-note">
              <Bi
                hi={`डेमो समूह: ${h.members.length} नमूना सदस्य। यह कॉपी सिर्फ़ आपकी है, कभी भी रीसेट करें।`}
                en={`Demo group: ${h.members.length} sample members. This copy is yours alone; reset it any time.`}
              />{" "}
              <IntroLink />
            </p>
          </section>

          <div className="page-action" data-tour="h-start">
            <StartMeetingButton resume={h.openMeeting?.id} />
            {h.openMeeting && (
              <>
                {/* closing posts the balances; it lives on the summary, which was two taps deep and easy to miss */}
                <Link href={`/meeting/${h.openMeeting.id}/summary`} className="btn btn-ghost w-full">
                  <Bi hi="मीटिंग का हिसाब देखें और बंद करें" en="See the summary and close the meeting" />
                </Link>
                <p className="book-note text-center">
                  <Bi
                    hi={<>{dateLabel(h.openMeeting.date)} की मीटिंग खुली है। बंद करने पर सबकी बचत और लोन पक्के होंगे।</>}
                    en={<>The meeting of {dateLabel(h.openMeeting.date)} is open. Closing it makes everyone&apos;s balances final.</>}
                  />
                </p>
              </>
            )}
          </div>
        </div>

        <div className="home-side">
          <nav aria-label="Sections" data-tour="h-tiles">
            <ul className="tiles">
              {tiles.map((t) => (
                <li key={t.href}>
                  <Link href={t.href} className="tile" data-tone={t.tone}>
                    <span className="tile-icon">{t.icon}</span>
                    <Bi hi={t.hi} en={t.en} className="tile-label" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {lastClosed && (
            <p className="book-note">
              <Bi
                hi={<>पिछली मीटिंग {dateLabel(lastClosed.date)}: <Rupees n={lastClosed.expected} /> जमा, {lastClosed.totals.present} उपस्थित</>}
                en={<>Last meeting {dateLabel(lastClosed.date)}<span className="en-only">: <Rupees n={lastClosed.expected} /> collected, {lastClosed.totals.present} present</span></>}
              />{" "}
              <Link href={`/meetings/${lastClosed.id}/register`} className="mtg-textlink !inline-flex !items-center">
                <Bi hi="रजिस्टर" en="Register" />
              </Link>
            </p>
          )}
          <div data-tour="h-voice">
            <HomeVoice members={h.members} openMeetingId={h.openMeeting?.id} />
          </div>
          <div className="page-foot">
            <div data-tour="h-engine">
              <VoiceEngineChip />
            </div>
            <div data-tour="h-reset">
              <ResetDemoButton />
            </div>
          </div>
        </div>
      </div>
      <FirstVisitIntro memberCount={h.members.length} />
      <Tour name="home" />
    </Shell>
  );
}
