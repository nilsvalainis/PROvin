const MONEY_SYMBOL: Record<string, string> = { EUR: "€", USD: "$", GBP: "£" };

function groupMoneyThousands(intDigits: string): string {
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/**
 * Deterministisks centu → teksts (SSR/klienta hidrācijai). LV: `39,99 €`; USD: `4,50 $`.
 */
export function formatMoneyCentsDisplay(
  amountCents: number | null | undefined,
  currency: string | null | undefined,
): string {
  if (amountCents == null || typeof amountCents !== "number" || !Number.isFinite(amountCents)) return "-";
  const code =
    typeof currency === "string" && currency.trim().length >= 3 ? currency.trim().toUpperCase().slice(0, 3) : "EUR";
  const sign = amountCents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(amountCents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  const amount = `${groupMoneyThousands(String(whole))},${frac}`;
  const sym = MONEY_SYMBOL[code] ?? code;
  return `${sign}${amount} ${sym}`;
}

export function formatMoneyEur(amountCents: number | null | undefined, currency: string | null | undefined): string {
  return formatMoneyCentsDisplay(amountCents, currency);
}
