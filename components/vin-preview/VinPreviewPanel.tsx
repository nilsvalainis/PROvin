import type { VinPreviewView } from "@/hooks/useVinPreview";
import { getVinPreviewCopy } from "@/lib/vin-preview-copy";
import styles from "./vin-preview.module.css";

/** «2019-2024», viens gads vai nekas. */
function years(from?: number, to?: number): string {
  if (!from || !to) return "";
  return from === to ? String(from) : `${from}-${to}`;
}

/** Priekšskats pasūtījuma kartītē: datu veids, gadi, aizklāta vērtība (pelēka josla - vērtību serveris nesūta) un skaits. */
export function VinPreviewPanel({ view, locale }: { view: VinPreviewView; locale: string }) {
  const copy = getVinPreviewCopy(locale);
  const { status, items } = view;
  return (
    <div className={styles.panel} role="status" aria-busy={status === "loading"} data-vin-preview={status}>
      {status === "empty" ? (
        <>
          <p className={styles.title}>{copy.empty}</p>
          <p className={styles.note}>{copy.emptyNote}</p>
        </>
      ) : (
        <>
          <p className={styles.title}>{items.length ? copy.title : copy.loading}</p>
          {items.length ? (
            <ul className={styles.rows}>
              {items.map((item) => (
                <li key={item.type}>
                  <span className={styles.name}>{copy.types[item.type]}</span>
                  <span className={styles.years}>{years(item.from, item.to)}</span>
                  <i className={styles.veil} aria-hidden />
                  <b>{item.count}</b>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.wait} aria-hidden>
              <i />
              <i />
            </div>
          )}
          {status === "found" ? <p className={styles.note}>{copy.foundNote}</p> : null}
          {status === "loading" && view.slow ? <p className={styles.note}>{copy.slow}</p> : null}
        </>
      )}
    </div>
  );
}
