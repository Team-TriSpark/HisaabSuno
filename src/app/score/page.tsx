import type { Metadata } from "next";
import { ScoreScreen } from "@/components/screens/ScoreScreen";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "बैंक-तैयार स्कोर / Bank-ready score" };

export default function ScorePage() {
  return (
    <Shell wide title={{ hi: "बैंक-तैयार स्कोर", en: "Bank-ready score" }} back="/">
      <ScoreScreen />
    </Shell>
  );
}
