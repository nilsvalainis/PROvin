import "server-only";
import { checkoutAmountCentsToEur } from "@/lib/google-ads";
import { getStripe } from "@/lib/stripe";
import { resolveCheckoutSessionAmountTotalCents } from "@/lib/stripe-session";
import { thanksOrderFromSession, type ThanksOrder } from "@/lib/thanks-order";

/**
 * Stripe Checkout sesija pateicības lapai.
 * `missing` - Stripe skaidri pasaka, ka apmaksas (vai sesijas) nav; `unknown` - Stripe neatbildēja, tad klientam
 * nedrīkst rakstīt «maksājumu neredzam». `valueEur` - konversijai, tikai apmaksātai sesijai ar summu.
 * `order` (produkts, termiņš, VIN) - tikai apmaksātai vai pabeigtai sesijai; neapmaksātai un Stripe kļūdai `null`.
 */
export type CheckoutPaidState = { status: "paid" | "missing" | "unknown"; valueEur: number | null; order: ThanksOrder | null };

export async function getCheckoutPaidState(sessionId: string): Promise<CheckoutPaidState> {
  const id = sessionId.trim();
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return { status: "missing", valueEur: null, order: null };
  try {
    const session = await getStripe().checkout.sessions.retrieve(id, { timeout: 8_000 });
    // 100 % atlaide: naudas nav, bet pasūtījums ir pabeigts.
    if (session.payment_status === "no_payment_required") return { status: "paid", valueEur: null, order: thanksOrderFromSession(session) };
    if (session.payment_status !== "paid") {
      // Pabeigta sesija ar vēl ejošu maksājumu (bankas pārskaitījums) nav «neredzam».
      return session.status === "complete"
        ? { status: "unknown", valueEur: null, order: thanksOrderFromSession(session) }
        : { status: "missing", valueEur: null, order: null };
    }
    const cents = resolveCheckoutSessionAmountTotalCents(session) ?? session.amount_total;
    return {
      status: "paid",
      valueEur: typeof cents === "number" && cents > 0 ? checkoutAmountCentsToEur(cents) : null,
      order: thanksOrderFromSession(session),
    };
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    return { status: code === "resource_missing" ? "missing" : "unknown", valueEur: null, order: null };
  }
}

/** Apmaksātas Stripe Checkout sesijas summa (EUR). Kļūda / neapmaksāts = `null`. */
export async function getPaidCheckoutConversionValueEur(sessionId: string): Promise<number | null> {
  return (await getCheckoutPaidState(sessionId)).valueEur;
}
