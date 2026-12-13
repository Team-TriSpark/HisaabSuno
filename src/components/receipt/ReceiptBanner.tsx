import { Bi } from "@/components/Bi";
import { formatReceipt } from "@/lib/receipt";
import styles from "./receipt.module.css";

/** Shown right after "haan" saves an entry: the receipt number, big enough to read out. code null = saved on the phone. */
export function ReceiptBanner({ code, name }: { code: string | null; name: { hi: string; en: string } }) {
  return (
    <div className={styles.banner} role="status" aria-live="polite">
      <span className={styles.bannerWho}>
        <Bi hi={name.hi} en={name.en} />
      </span>
      {code ? (
        <>
          <Bi hi="रसीद नंबर" en="Receipt number" />
          <b className={styles.bannerNo}>{formatReceipt(code)}</b>
        </>
      ) : (
        <Bi hi="रसीद नंबर सिंक के बाद" en="Receipt after sync" />
      )}
    </div>
  );
}
