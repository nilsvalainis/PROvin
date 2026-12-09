import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { hostnameFromHostHeader } from "@/lib/b2b-demo-host";
import { shouldBlockPublicIndexing } from "@/lib/host-deployment";
import { getPublicSiteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

function productionRobots(): MetadataRoute.Robots {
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
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}

export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const host = hostnameFromHostHeader(h.get("x-forwarded-host") ?? h.get("host"));
  if (shouldBlockPublicIndexing(host, process.env as { VERCEL_ENV?: string })) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
    };
  }
  return productionRobots();
}
