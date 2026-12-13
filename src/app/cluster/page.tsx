import type { Metadata } from "next";
import { ClusterScreen } from "@/components/screens/ClusterScreen";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "सीआरपी व्यू / CRP view" };

export default function ClusterPage() {
  return (
    <Shell wide title={{ hi: "सीआरपी व्यू: किससे मिलना है", en: "CRP view: who to visit" }} back="/">
      <ClusterScreen />
    </Shell>
  );
}
