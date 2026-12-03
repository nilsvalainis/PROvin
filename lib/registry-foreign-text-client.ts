import type { ClientReportPayload } from "@/lib/client-report-html";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  applyRegistryForeignTranslations,
  collectRegistryForeignTextsDeep,
  mapStringsDeep,
} from "@/lib/registry-foreign-text";

const BATCH = 40;

/**
 * Valstu reģistru apskašu trūkumu teksti oriģinālvalodā (DK/SE/FI/NL/EE) -> atskaites valodā pirms PDF būves.
 * Tulkojums tiek SAGLABĀTS pasūtījumam (`/api/admin/auction-text-translate`, kešs) - AI tikai jauniem tekstiem.
 * Kļūda netraucē PDF: teksts paliek oriģinālā. `fetchFn` - testiem.
 */
export async function translateRegistryForeignTextsForPdf(
  payload: ClientReportPayload,
  sessionId: string,
  lang: ClientReportLang,
  fetchFn: typeof fetch = fetch,
): Promise<ClientReportPayload> {
  const sources = collectRegistryForeignTextsDeep([payload.manualVendorBlocks, payload.citiAvoti]);
  const map: Record<string, string> = {};
  for (let i = 0; i < sources.length; i += BATCH) {
    try {
      const res = await fetchFn("/api/admin/auction-text-translate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, lang, texts: sources.slice(i, i + BATCH) }),
      });
      const data = (await res.json().catch(() => null)) as { translations?: Record<string, string> } | null;
      if (res.ok && data?.translations) Object.assign(map, data.translations);
    } catch (e) {
      console.warn("[pdf] reģistru trūkumu tulkojums neizdevās", e instanceof Error ? e.message : e);
    }
  }
  const fn = (s: string) => (s.length < 700 ? applyRegistryForeignTranslations(s, map, lang) : s);
  // Vārdnīcas tulkojumi (igauņu u.c.) darbojas arī bez AI - tāpēc pielieto vienmēr.
  const mvb = payload.manualVendorBlocks ? mapStringsDeep(payload.manualVendorBlocks, fn) : payload.manualVendorBlocks;
  const citi = payload.citiAvoti ? mapStringsDeep(payload.citiAvoti, fn) : payload.citiAvoti;
  if (mvb === payload.manualVendorBlocks && citi === payload.citiAvoti) return payload;
  return { ...payload, manualVendorBlocks: mvb, citiAvoti: citi };
}
