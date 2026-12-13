import { Bi } from "@/components/Bi";
import { formatReceipt } from "@/lib/receipt";
import styles from "./receipt.module.css";

/** "Receipt 472 913": the number the member was given when her entry was confirmed. */
export function ReceiptNo({ code }: { code: string }) {
  return (
    <span className={styles.no}>
      <Bi hi="रसीद" en="Receipt" /> <b>{formatReceipt(code)}</b>
    </span>
  );
}
