import "server-only";

import { vinStickyHttpProxyUrl } from "@/lib/captcha-solver";
import { scanFetch } from "@/lib/vin-scan/http";
import { autoistorijaPreviewUrl, classifyAutoistorijaResponse } from "@/lib/vin-scan/parse-autoistorija";
import { buildVinScanIndicator, type VinScanContext, type VinScanIndicator } from "@/lib/vin-scan/types";
import { isCloudflareChallengeHtml } from "@/lib/vin-sources/html-extract";
import { logRouteError } from "@/lib/api-route-errors";

const ID = "autoistorija_lt" as const;
const FETCH_TIMEOUT_MS = 10_000;

type Page = { status: number; text: string; location?: string };

async function getPreview(url: string, proxyUrl?: string): Promise<Page> {
  // Pārsūtījumam uz /lookup/ nesekojam: robots.txt to aizliedz (sk. parse-autoistorija.ts).
  const res = await scanFetch(url, {
    headers: { accept: "text/html,application/xhtml+xml", "accept-language": "lt,en;q=0.8" },
    timeoutMs: FETCH_TIMEOUT_MS,
    redirect: "manual",
    ...(proxyUrl ? { proxyUrl } : {}),
  });
  return { status: res.status, text: res.text, ...(res.location ? { location: res.location } : {}) };
}

function blocked(page: Page): boolean {
  return isCloudflareChallengeHtml(page.text, page.status) || page.status === 403 || page.status === 429;
}

/**
 * autoistorija.lt priekšskatījums. Vispirms tieši; ja Cloudflare bloķē datucentra IP (Vercel),
 * vienreiz caur Hetzner sticky proxy (VIN_PROXY_URL; tinyproxy atļauju sarakstā jābūt autoistorija.lt).
 */
export async function probeAutoistorija(ctx: VinScanContext): Promise<VinScanIndicator> {
  const url = autoistorijaPreviewUrl(ctx.vin);
  try {
    let page = await getPreview(url);
    const proxy = blocked(page) ? vinStickyHttpProxyUrl() : undefined;
    if (proxy) page = await getPreview(url, proxy).catch(() => page);
    const parsed = classifyAutoistorijaResponse({
      vin: ctx.vin,
      status: page.status,
      html: page.text,
      location: page.location,
      isChallenge: isCloudflareChallengeHtml(page.text, page.status),
    });
    return buildVinScanIndicator(ID, ctx.vin, parsed, ctx.plates);
  } catch (e) {
    logRouteError("vin-scan/probe-autoistorija", e);

    const timedOut = e instanceof Error && e.message === "timeout";
    return buildVinScanIndicator(
      ID,
      ctx.vin,
      { status: timedOut ? "timeout" : "unknown", summary: timedOut ? "Avots neatbildēja laikā" : "Avotu neizdevās nolasīt", openUrl: url },
      ctx.plates,
    );
  }
}
