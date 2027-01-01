import "server-only";

/**
 * 26.11 jaunie VIN SCAN avoti: Čehijas policijas zagto auto meklēšana (automātiski, bez captcha),
 * un saišu avoti (Kanādas CPIC / IBC).
 */
import { vinScanCatalogItem, type VinScanSourceId } from "@/lib/vin-scan/catalog";
import {
  CZ_POLICE_BASE_URL,
  czPoliceSearchUrl,
  parseCzPoliceDetail,
  parseCzPoliceHits,
  parseCzPoliceSearch,
  type CzPoliceDetail,
} from "@/lib/vin-scan/cz-police";
import { scanFetch } from "@/lib/vin-scan/http";
import { buildVinScanIndicator, type VinScanContext, type VinScanIndicator, type VinScanParse } from "@/lib/vin-scan/types";

function done(id: VinScanSourceId, ctx: VinScanContext, parsed: VinScanParse): VinScanIndicator {
  return buildVinScanIndicator(id, ctx.vin, parsed, ctx.plates);
}

function failed(id: VinScanSourceId, ctx: VinScanContext, e: unknown, openUrl?: string): VinScanIndicator {
  const timedOut = e instanceof Error && e.message === "timeout";
  return done(id, ctx, {
    status: timedOut ? "timeout" : "unknown",
    summary: timedOut ? "Avots neatbildēja laikā" : "Avotu neizdevās nolasīt",
    ...(openUrl ? { openUrl } : {}),
  });
}

const CZ_SEARCH_TIMEOUT_MS = 9_000;
const CZ_DETAIL_TIMEOUT_MS = 4_000;

/** Viens GET `?Vin=`; tikai trāpījuma gadījumā vēl viens GET uz detaļu lapu (krāsa, gads, datums). */
export async function probeCzPolice(ctx: VinScanContext): Promise<VinScanIndicator> {
  const url = czPoliceSearchUrl(ctx.vin);
  try {
    const res = await scanFetch(url, { headers: { accept: "text/html", "accept-language": "cs,en;q=0.8" }, timeoutMs: CZ_SEARCH_TIMEOUT_MS });
    let detail: CzPoliceDetail | null = null;
    const hit = res.status === 200 ? parseCzPoliceHits(res.text, ctx.vin)[0] : undefined;
    if (hit?.detailUrl && hit.detailUrl.startsWith(CZ_POLICE_BASE_URL)) {
      try {
        const page = await scanFetch(hit.detailUrl, { headers: { accept: "text/html" }, timeoutMs: CZ_DETAIL_TIMEOUT_MS });
        if (page.status === 200) detail = parseCzPoliceDetail(page.text);
      } catch {
        detail = null;
      }
    }
    return done("cz_patrani", ctx, parseCzPoliceSearch(res.status, res.text, ctx.vin, detail));
  } catch (e) {
    return failed("cz_patrani", ctx, e, url);
  }
}

/** Saišu avoti: serveris lapu nelasa, rinda ir tikai «Atvērt pārlūkā». */
export function probeLinkOnly(id: VinScanSourceId, ctx: VinScanContext): VinScanIndicator {
  const item = vinScanCatalogItem(id);
  return done(id, ctx, {
    status: "browser_only",
    summary: `${item.label}: pārbaude pārlūkā`,
    openUrl: item.openUrl(ctx.vin, ctx.plates, ctx.listingUrl),
  });
}
