/**
 * Kanoniskā wa.me saite admin un klientu WhatsApp melnrakstiem.
 */
import { normalizeWhatsAppPhoneDigits } from "@/lib/admin-whatsapp-phone";

/** Drošs griests encoded `text=` parametram (daži pārlūki saīsina garākas saites). */
export const WHATSAPP_WA_ME_MAX_ENCODED_TEXT_LENGTH = 2048;

export const WHATSAPP_WA_ME_TRUNCATION_SUFFIX = "\n\n(Teksts saīsināts.)";

const MUSTACHE_PLACEHOLDER_RE = /\{\{[#/^>!]?[^}]+\}\}/g;
const BRACE_PLACEHOLDER_RE = /\{[a-zA-Z0-9_]+\}/g;

/** Noņem neaizpildītus šablona vietturus un acīmredzamas `undefined`/`null` vērtības. */
export function sanitizeWhatsAppOutText(text: string): string {
  const t = (text ?? "").trim();
  if (!t || t === "undefined" || t === "null") return "";
  return t
    .replace(MUSTACHE_PLACEHOLDER_RE, "")
    .replace(BRACE_PLACEHOLDER_RE, "")
    .replace(/ {2,}/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Saīsina tekstu, lai `encodeURIComponent` ne pārsniedz griestu; pievieno skaidru beigas zīmi. */
export function truncateTextForWaMeEncodedUrl(
  text: string,
  maxEncoded: number = WHATSAPP_WA_ME_MAX_ENCODED_TEXT_LENGTH,
): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (encodeURIComponent(trimmed).length <= maxEncoded) return trimmed;

  const suffix = WHATSAPP_WA_ME_TRUNCATION_SUFFIX;
  const suffixEncodedLen = encodeURIComponent(suffix).length;
  const bodyBudget = Math.max(0, maxEncoded - suffixEncodedLen);
  if (bodyBudget === 0) return suffix.trim();

  let low = 0;
  let high = trimmed.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const slice = trimmed.slice(0, mid);
    if (encodeURIComponent(slice).length <= bodyBudget) low = mid;
    else high = mid - 1;
  }
  if (low === 0) return suffix.trim();
  return trimmed.slice(0, low) + suffix;
}

export function prepareWhatsAppTextForUrl(text: string | null | undefined): string {
  const clean = sanitizeWhatsAppOutText((text ?? "").trim());
  if (!clean) return "";
  return truncateTextForWaMeEncodedUrl(clean);
}

/**
 * `wa.me` saite ar normalizētu tālruni un kodētu tekstu.
 * Bez derīga numura, bet ar tekstu: `https://wa.me/?text=...`
 * Bez teksta: `https://wa.me/` vai `https://wa.me/<cipari>`
 */
export function buildWaMeUrl(rawPhone: string | null | undefined, rawText?: string | null): string {
  const digits = normalizeWhatsAppPhoneDigits(rawPhone);
  const prepared = prepareWhatsAppTextForUrl(rawText);
  const base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
  if (!prepared) return base;
  return `${base}?text=${encodeURIComponent(prepared)}`;
}