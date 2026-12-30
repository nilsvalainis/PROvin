/**
 * Dīlera «datu nav» atmaksa, kad klients maksājis arī par «Steidzami»: atgriež VISU, bet neko divreiz.
 * Piemaksa ir vai nu pamata maksājumā, vai atsevišķā (`addon`), un nokavēta termiņa dēļ var būt jau atmaksāta.
 */
export type DealerRefundPlan =
  /** Kaut kas cits jau daļēji atmaksāts - automātiski neturpina. */
  | { kind: "partial"; refundedCents: number }
  /** Viss jau atmaksāts. */
  | { kind: "full"; totalCents: number }
  | { kind: "refund"; parentCents: number; addonCents: number; totalCents: number };

export function planDealerRefund(args: {
  parentCents: number;
  parentRefundedCents: number;
  /** Automātiski atmaksātā piemaksa pamata maksājumā (žurnāls `urgent_refund`); citādi 0. */
  autoSurchargeCents: number;
  addon: { priceCents: number; refundedCents: number } | null;
}): DealerRefundPlan {
  const { parentCents, parentRefundedCents, autoSurchargeCents, addon } = args;
  const totalCents = parentCents + (addon?.priceCents ?? 0);
  const addonLeft = addon ? addon.priceCents - addon.refundedCents : 0;
  if (addon && addonLeft !== 0 && addonLeft !== addon.priceCents) {
    return { kind: "partial", refundedCents: parentRefundedCents + addon.refundedCents };
  }
  const parentLeft = Math.max(0, parentCents - parentRefundedCents);
  const surchargeOnly = !addon && autoSurchargeCents > 0 && parentRefundedCents === autoSurchargeCents;
  if (parentRefundedCents > 0 && parentLeft > 0 && !surchargeOnly) {
    return { kind: "partial", refundedCents: parentRefundedCents + (addon?.refundedCents ?? 0) };
  }
  if (parentLeft === 0 && addonLeft === 0) return { kind: "full", totalCents };
  return { kind: "refund", parentCents: parentLeft, addonCents: addonLeft, totalCents };
}
