import { loadUrgentAddonView, type UrgentAddonView } from "@/lib/urgent-addon-service";
import { urgentAddonUsefulUntilMs } from "@/lib/urgent-addon-core";
import { getUrgentCopy, urgentWhen } from "@/lib/urgent-order-copy";
import { UrgentAddonCard } from "./UrgentAddonCard";
import styles from "./urgent-addon.module.css";

/** Pateicības lapas «Vari saņemt ātrāk». Kļūda vai nepieejams - nerāda neko; pati lapa no tā nav atkarīga. */
export async function UrgentAddonOffer({
  parentSessionId,
  returned,
  locale,
}: {
  parentSessionId: string;
  returned: boolean;
  locale: string;
}) {
  const nowMs = Date.now();
  let view: UrgentAddonView | null = null;
  try {
    view = await loadUrgentAddonView(parentSessionId, { returned, nowMs });
  } catch (e) {
    console.warn("[paldies] urgent addon view failed", e instanceof Error ? e.message.slice(0, 200) : e);
  }
  if (!view) return null;
  const copy = getUrgentCopy(locale);
  if (view.kind === "offer") {
    return (
      <UrgentAddonCard
        product={view.product}
        initialQuote={view.quote}
        initialNowMs={nowMs}
        usefulUntilMs={urgentAddonUsefulUntilMs(view.product, view.parentCreated)}
        locale={locale}
      />
    );
  }
  return (
    <section className={styles.card} data-urgent-addon={view.kind} role="status">
      {view.kind === "done" ? <h2 className={styles.title}>{copy.addon.doneTitle}</h2> : null}
      <p className={styles.line}>
        {view.kind === "done"
          ? Date.parse(view.deadlineIso) > nowMs
            ? copy.addon.line[view.product](urgentWhen(view.deadlineIso, nowMs, locale))
            : null
          : copy.addon.pending}
      </p>
    </section>
  );
}
