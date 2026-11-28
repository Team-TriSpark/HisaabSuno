"use client";

import { Bi } from "./Bi";
import { PrintIcon } from "./Icons";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary on-dark no-print">
      <PrintIcon /> <Bi hi="प्रिंट करें" en="Print" />
    </button>
  );
}
