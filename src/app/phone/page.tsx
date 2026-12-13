import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { PhoneDemo } from "@/components/PhoneDemo";

export const metadata: Metadata = { title: "फोन पर बैलेंस (डेमो) / Phone balance (demo)" };

/** Demo: a keypad phone that "answers" a roll number and speaks her balance in her language. Simulated, not a phone line. */
export default function PhonePage() {
  return (
    <Shell title={{ hi: "फोन पर बैलेंस (डेमो)", en: "Phone balance (demo)" }} back="/members">
      <PhoneDemo />
    </Shell>
  );
}
