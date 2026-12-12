import type { Metadata } from "next";
import { BenchScreen } from "@/components/screens/BenchScreen";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Voice benchmark", robots: { index: false, follow: false } };

export default function BenchPage() {
  return (
    <Shell wide title={{ hi: "आवाज़ बेंचमार्क (टीम)", en: "Voice benchmark (team tool)" }} back="/">
      <BenchScreen />
    </Shell>
  );
}
