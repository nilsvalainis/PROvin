import type { MetadataRoute } from "next";
import { getPublicSiteOrigin } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const base = getPublicSiteOrigin().replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api/admin",
          "/test-pricing",
          "/test-checkout",
          "/demo/",
          "/b2b-demo",
          "/b2b-demo/",
          "/view/",
          "/p/",
          "/a/",
          "/s/",
          "/b/",
          "/*/atskaite/",
          "/klienta-atskaite/",
          "/api/atskaite/",
          "/*/izvele/",
          "/izsoles-izvele/",
          "/api/izvele/",
          "/pasutit",
          "/paldies",
          "/partneriem/konts",
          "/partneriem/parole",
          "/partneriem/registracija",
          "/partneriem/apstiprinat",
          /** `localePrefix: "always"`: faktiskie URL ir ar `/{locale}/…`. */
          "/*/pasutit",
          "/*/paldies",
          "/*/partneriem/konts",
          "/*/partneriem/parole",
          "/*/partneriem/registracija",
          "/*/partneriem/apstiprinat",
          "/*/papildinajums/",
          "/*/provin-select-pieteikums",
          "/*/dev/",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
