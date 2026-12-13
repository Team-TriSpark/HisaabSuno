import { Bi } from "@/components/Bi";
import { formatReceipt } from "@/lib/receipt";
import "./receipt.css";

/** "Receipt 472 913": the number the member was given when her entry was confirmed. */
export function ReceiptNo({ code }: { code: string }) {
  return (
    <span className="rc-no">
      <Bi hi="रसीद" en="Receipt" /> <b>{formatReceipt(code)}</b>
    </span>
  );
}
