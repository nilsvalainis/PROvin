/**
 * Paldies lapa (/paldies): ko pircējs pasūtīja, kad tas būs gatavs un kuram auto.
 *
 * Dati nāk TIKAI no Stripe sesijas, kuru pircējs atvēris (`session_id` no Stripe vai parakstītā httpOnly
 * sīkdatne) - VIN nekad neņem no URL. `thanksOrderFromSession` sauc tikai apmaksātai / pabeigtai sesijai.
 */
import type Stripe from "stripe";
import { isValidPlateNumber, isValidVin, normalizePlateNumber, normalizeVin } from "@/lib/order-field-validation";
import { parseUrgentMetadata, rigaParts, type UrgentPhase, type UrgentProduct } from "@/lib/urgent-order";
import { getUrgentCopy, urgentReadyLabel } from "@/lib/urgent-order-copy";

export type ThanksProduct = "audits" | "dealer" | "mini";

export type ThanksOrder = {
  /** `null` - produkts nav droši zināms (operatora saites, vecās sesijas): lapa paliek vispārīga. */
  product: ThanksProduct | null;
  urgent: { phase: UrgentPhase | null; deadlineIso: string } | null;
  car: { kind: "vin" | "plate"; value: string } | null;
  orderedAtMs: number | null;
};

const PRODUCT_BY_LINE: Record<string, ThanksProduct> = {
  premium: "audits",
  audits: "audits",
  dealer: "dealer",
  mini: "mini",
  plus: "mini",
  listing_filter: "mini",
};

function thanksCar(raw: string | null | undefined): ThanksOrder["car"] {
  const v = (raw ?? "").trim();
  if (isValidVin(v)) return { kind: "vin", value: normalizeVin(v) };
  if (isValidPlateNumber(v)) return { kind: "plate", value: normalizePlateNumber(v) };
  return null;
}

export function thanksOrderFromSession(
  session: Pick<Stripe.Checkout.Session, "metadata" | "created" | "custom_fields">,
): ThanksOrder {
  const meta = session.metadata ?? {};
  const line = (meta.checkout_line?.trim() || meta.product_tier?.trim() || "").toLowerCase();
  const urgent = parseUrgentMetadata(meta);
  const vinField = session.custom_fields?.find((f) => f.key === "vin")?.text?.value;
  return {
    product: PRODUCT_BY_LINE[line] ?? null,
    urgent: urgent ? { phase: urgent.phase, deadlineIso: urgent.deadlineIso } : null,
    car: thanksCar(meta.vin) ?? thanksCar(vinField),
    orderedAtMs: typeof session.created === "number" ? session.created * 1000 : null,
  };
}

function rigaDayKey(ms: number): string {
  const p = rigaParts(ms);
  return `${p.y}-${p.m}-${p.d}`;
}

/** «23.12.2026 12:00»; pusnakts - iepriekšējās dienas «24:00», kā solīts checkout. */
function deadlineLabel(iso: string): string {
  const ms = Date.parse(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  const at = rigaParts(ms);
  const midnight = at.h === 0 && at.mi === 0;
  const day = midnight ? rigaParts(ms - 60_000) : at;
  return `${two(day.d)}.${two(day.m)}.${day.y} ${midnight ? "24:00" : `${two(at.h)}:${two(at.mi)}`}`;
}

/** Solījums ar «šodien» / «rīt» der tikai pasūtījuma dienā (lapu ar sīkdatni var atvērt vēl 7 dienas). */
function isDayRelative(product: UrgentProduct, phase: UrgentPhase): boolean {
  return product === "audits" ? phase !== "late" : phase !== "early";
}

/** Termiņš pēc produkta; `null` - lapa rāda savu noklusējuma tekstu. */
export function thanksTurnaround(order: ThanksOrder | null, locale: string, nowMs: number): string | null {
  if (!order || (order.product !== "audits" && order.product !== "dealer")) return null;
  const product = order.product;
  if (order.urgent) {
    const { phase, deadlineIso } = order.urgent;
    const sameDay = order.orderedAtMs != null && rigaDayKey(order.orderedAtMs) === rigaDayKey(nowMs);
    if (!phase || (isDayRelative(product, phase) && !sameDay)) return deadlineLabel(deadlineIso);
    return urgentReadyLabel(product, phase, locale);
  }
  return product === "dealer" ? getUrgentCopy(locale).standardTurnaround.dealer : null;
}

export type ThanksStep = { title: string; note: string };

/** Soļi no `thanks.json`: 2. solim termiņš, 3. solim produkta nosaukums. Skaits nemainās. */
export function thanksSteps(
  base: readonly ThanksStep[],
  order: ThanksOrder | null,
  opts: { locale: string; nowMs: number; reportTitles: { dealer: string; mini: string } },
): ThanksStep[] {
  const turnaround = thanksTurnaround(order, opts.locale, opts.nowMs);
  const product = order?.product;
  const reportTitle = product === "dealer" || product === "mini" ? opts.reportTitles[product] : null;
  return base.map((step, i) => {
    if (i === 1 && turnaround) return { ...step, note: turnaround };
    if (i === 2 && reportTitle) return { ...step, title: reportTitle };
    return step;
  });
}
