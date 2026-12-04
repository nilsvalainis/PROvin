"use client";

import { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import {
  CONSENT_STORAGE_KEY,
  parseConsent,
  PROVIN_CONSENT_UPDATED_EVENT,
} from "@/lib/cookie-consent";
import { MetaPixel } from "@/components/MetaPixel";
import { shouldEnablePublicSiteAnalytics } from "@/lib/analytics-public-scope";
import { buildGtagConfigSnippet, gtagScriptId } from "@/lib/google-ads";

function readAdsPixelAllowed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    // Meta un TikTok pikseļi = reklāmas kategorija (`ads`), neatkarīgi no `analytics`.
    return parseConsent(raw)?.ads === true;
  } catch {
    return false;
  }
}

type Props = {
  /** Derīgs `G-…` no servera (`getGaMeasurementId`); `null` — GA neielādē. */
  gaMeasurementId: string | null;
  /** TikTok Pixel SDK ID; `null` — pixel neielādē. */
  tiktokPixelId: string | null;
  /** Meta Pixel ID; `null` — fbevents.js neielādē. */
  metaPixelId: string | null;
  /** Hosts (bez porta). Ja nav dots — nolasa klientā (`window.location`), lai izkārtojums nelasa `headers()` un lapas paliek statiskas/CDN kešojamas. */
  requestHostname?: string | null;
};

/**
 * Vercel Web Analytics - visiem apmeklējumiem (agregēti, pirmās puses mitināšanas statistika).
 * Google tag (GA4 + Google Ads): Consent Mode v2 ADVANCED. gtag.js ielādējas vienmēr;
 *   RootHtml liek default denied pirms taga, josla dara consent update.
 * TikTok Pixel / Meta Pixel - tikai pēc sīkdatņu joslas piekrišanas analītikai.
 */
export function ConsentAwareAnalytics({
  gaMeasurementId,
  tiktokPixelId,
  metaPixelId,
  requestHostname,
}: Props) {
  const pathname = usePathname() ?? "/";
  const [adsAllowed, setAdsAllowed] = useState(false);

  const [clientHost, setClientHost] = useState<string | null | undefined>(requestHostname ?? undefined);
  useEffect(() => {
    if (requestHostname === undefined || requestHostname === null) setClientHost(window.location.hostname.toLowerCase());
  }, [requestHostname]);
  // Līdz hosts zināms — analītiku neieslēdzam (citādi preview domēni uz brīdi skaitītos).
  const analyticsEnabled = clientHost !== undefined && shouldEnablePublicSiteAnalytics(pathname, clientHost);

  const sync = useCallback(() => {
    setAdsAllowed(readAdsPixelAllowed());
  }, []);

  useEffect(() => {
    sync();
    const onCustom = () => sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key === CONSENT_STORAGE_KEY) sync();
    };
    window.addEventListener(PROVIN_CONSENT_UPDATED_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PROVIN_CONSENT_UPDATED_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, [sync]);

  const id = gaMeasurementId;
  const ttPixel = tiktokPixelId;
  const fbPixel = metaPixelId;
  const loaderId = gtagScriptId(id);

  if (!analyticsEnabled) {
    return null;
  }

  return (
    <>
      <Analytics />
      <SpeedInsights />
      {loaderId ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(loaderId)}`}
            strategy="afterInteractive"
          />
          <Script id="ga4-gtag-config" strategy="afterInteractive">
            {buildGtagConfigSnippet(id)}
          </Script>
        </>
      ) : null}
      {adsAllowed && fbPixel ? <MetaPixel pixelId={fbPixel} /> : null}
      {adsAllowed && ttPixel ? (
        <Script id="tiktok-pixel" strategy="afterInteractive">
          {`!function (w, d, t) {
  w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(
var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script")
;n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};

  ttq.load(${JSON.stringify(ttPixel)});
  ttq.grantConsent();
  ttq.page();
}(window, document, 'ttq');`}
        </Script>
      ) : null}
    </>
  );
}
