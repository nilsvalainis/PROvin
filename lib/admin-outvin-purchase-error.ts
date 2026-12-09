/** Outvin pirkuma atgriezeniskā saite adminā bez HTTP koda un Type ID. */
export function outvinPurchaseFeedbackMessage(data: {
  purchaseMessage?: string;
  paymentRequired?: boolean;
  results?: Array<{ ok: boolean; httpStatus?: number }>;
}): string | null {
  if (typeof data.purchaseMessage === "string" && data.purchaseMessage.trim()) {
    return data.purchaseMessage.trim();
  }
  const failed = (data.results ?? []).filter((r) => !r.ok);
  if (failed.length === 0) return null;
  if (data.paymentRequired && failed.some((r) => r.httpStatus === 402)) {
    return "Kontā beidzās kredīti. Daļa datu var būt jau saglabāta.";
  }
  return "Daļa Outvin pieprasījumu neizdevās. Mēģini vēlreiz vai pārbaudi kontu.";
}