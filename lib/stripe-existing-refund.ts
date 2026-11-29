/**
 * Vai šim Stripe maksājumam jau ir atmaksa (arī veikta tieši Stripe pārvaldē, ārpus sistēmas).
 * Nils 29.11: dīlera atmaksas maršruts to atpazīst un pieraksta job, nevis atmaksā vēlreiz.
 * Tikai lasa - naudu neaiztiek.
 */
import "server-only";

import type Stripe from "stripe";

import type { StripeExistingRefund } from "@/lib/admin-dealer-data-refund";

type StripeLike = {
  paymentIntents: { retrieve: (id: string, params?: { expand?: string[] }) => Promise<unknown> };
  refunds: { list: (params: { payment_intent: string; limit?: number }) => Promise<{ data: unknown[] }> };
};

/**
 * `charge.amount_refunded` no maksājuma pēdējā charge; atmaksas id un laiks no refunds saraksta.
 * Kļūdas gadījumā met izņēmumu (izsaucējs tad atmaksu NEsāk).
 */
export async function readStripeExistingRefund(
  stripe: StripeLike | Stripe,
  paymentIntentId: string,
): Promise<StripeExistingRefund | null> {
  const s = stripe as unknown as StripeLike;
  const pi = (await s.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] })) as {
    latest_charge?: string | { amount_refunded?: number } | null;
  };
  const charge = pi?.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
  const amountRefundedCents =
    typeof charge?.amount_refunded === "number" && Number.isFinite(charge.amount_refunded)
      ? Math.max(0, Math.floor(charge.amount_refunded))
      : 0;
  if (amountRefundedCents <= 0) return null;
  let refundId: string | null = null;
  let at: string | null = null;
  try {
    const list = await s.refunds.list({ payment_intent: paymentIntentId, limit: 10 });
    const ok = (list.data as Array<{ id?: string; status?: string; created?: number }>).filter(
      (r) => r && r.status !== "failed" && r.status !== "canceled",
    );
    const latest = ok.sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
    if (latest?.id) refundId = latest.id;
    if (typeof latest?.created === "number") at = new Date(latest.created * 1000).toISOString();
  } catch {
    /* summa jau zināma no charge - id/laiks nav obligāti */
  }
  return { amountRefundedCents, refundId, at };
}
