import "server-only";
import { checkoutAmountCentsToEur } from "@/lib/google-ads";
import { isDealerDataAutoFetchOrder } from "@/lib/dealer-data-job-types";
import { getStripe } from "@/lib/stripe";
import { resolveCheckoutSessionAmountTotalCents } from "@/lib/stripe-session";
import { parseUrgentMetadata } from "@/lib/urgent-order";

/**
 * Stripe Checkout sesija pateicības lapai.
 * `missing` - Stripe skaidri pasaka, ka apmaksas (vai sesijas) nav; `unknown` - Stripe neatbildēja, tad klientam
 * nedrīkst rakstīt «maksājumu neredzam». `valueEur` - konversijai, tikai apmaksātai sesijai ar summu.
 */
export type CheckoutPaidState = {
  status: "paid" | "missing" | "unknown";
  valueEur: number | null;
  /** Privāts dīlera datu pasūtījums - pateicības lapā citi soļi un termiņš. */
  dealer?: true;
  /** Pasūtīts ar «Steidzami»: klientam apsolītais termiņš. */
  urgentDeadlineIso?: string;
};

export async function getCheckoutPaidState(sessionId: string): Promise<CheckoutPaidState> {
  const id = sessionId.trim();
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return { status: "missing", valueEur: null };
  try {
    const session = await getStripe().checkout.sessions.retrieve(id, { timeout: 8_000 });
    // 100 % atlaide: naudas nav, bet pasūtījums ir pabeigts.
    if (session.payment_status === "no_payment_required") return { status: "paid", valueEur: null };
    if (session.payment_status !== "paid") {
      // Pabeigta sesija ar vēl ejošu maksājumu (bankas pārskaitījums) nav «neredzam».
      return { status: session.status === "complete" ? "unknown" : "missing", valueEur: null };
    }
    const cents = resolveCheckoutSessionAmountTotalCents(session) ?? session.amount_total;
    const meta = session.metadata ?? {};
    const urgent = parseUrgentMetadata(meta);
    const dealer =
      !meta.partner_id && isDealerDataAutoFetchOrder({ checkoutLine: meta.checkout_line ?? null, amountTotalCents: cents ?? null });
    return {
      status: "paid",
      valueEur: typeof cents === "number" && cents > 0 ? checkoutAmountCentsToEur(cents) : null,
      ...(dealer ? { dealer: true as const } : {}),
      ...(urgent ? { urgentDeadlineIso: urgent.deadlineIso } : {}),
    };
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    return { status: code === "resource_missing" ? "missing" : "unknown", valueEur: null };
  }
}

/** Apmaksātas Stripe Checkout sesijas summa (EUR). Kļūda / neapmaksāts = `null`. */
export async function getPaidCheckoutConversionValueEur(sessionId: string): Promise<number | null> {
  return (await getCheckoutPaidState(sessionId)).valueEur;
}
