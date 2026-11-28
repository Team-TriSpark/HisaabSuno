import type { Metadata } from "next";
import Link from "next/link";
import { Bi } from "@/components/Bi";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "पेज नहीं मिला / Page not found" };

/** A missing page: a blank leaf of the book, and the way back to the group's page. */
export default function NotFound() {
  return (
    <Shell>
      <section className="book-head" aria-label="Not found">
        <h1 className="book-title">
          यह पन्ना नहीं मिला
          <span className="en" lang="en">
            This page could not be found
          </span>
        </h1>
        <p className="book-note">
          हो सकता है मीटिंग या सदस्य का नंबर गलत हो।
          <span className="en" lang="en">
            The meeting or member number may be wrong.
          </span>
        </p>
      </section>
      <div className="page-action mt-6">
        <Link href="/" className="btn btn-primary on-dark !min-h-16 text-lg">
          <Bi hi="होम पर जाएँ" en="Go to home" />
        </Link>
      </div>
    </Shell>
  );
}
