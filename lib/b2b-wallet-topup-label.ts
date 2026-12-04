import { B2B_CLIENT_BRAND } from "@/lib/b2b-pdf-brand";

/** Stripe produkta nosaukums partnera valodā (B2B klientam: PROVIN, bez .LV). */
export function b2bWalletTopupProductLabel(locale: string): string {
  const brand = B2B_CLIENT_BRAND;
  if (locale === "en") return `${brand} account top-up`;
  if (locale === "de") return `${brand} Kontoaufladung`;
  if (locale === "ru") return `Пополнение счёта ${brand}`;
  return `${brand} konta papildināšana`;
}