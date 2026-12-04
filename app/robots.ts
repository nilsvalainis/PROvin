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
          "/*/dev/",
          "/dev/",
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
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
