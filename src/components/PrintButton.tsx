"use client";

import { Bi } from "./Bi";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn btn-primary on-dark no-print">
      🖨 <Bi hi="प्रिंट करें" en="Print" />
    </button>
  );
}
