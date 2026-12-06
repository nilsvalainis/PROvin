import { stripLocalePrefix } from "@/i18n/locales";
import { ORDER_SECTION_ID } from "@/lib/order-section";
import { isProvinSelectPublic } from "@/lib/provin-select-flags";
import { PROVIN_SELECT_FORM_HASH, PROVIN_SELECT_SECTION_ID } from "@/lib/provin-select-section";

/** Sadaļu DOM `id` secība mājas lapā (scroll / rail — sakrīt ar dokumenta secību un izvēlnes rindām). */
export function getSiteRailHomeScrollIds(): readonly string[] {
  if (isProvinSelectPublic()) {
    return ["home-hero", PROVIN_SELECT_SECTION_ID] as const;
  }
  return ["home-hero"] as const;
}

export type SiteRailLabelKey =
  | "sakums"
  | "pakalpojumi"
  | "blogs"
  | "buj"
  | "provinSelect"
  | "kasSlapjasAizProvin"
  | "b2b";

export type SiteRailSection = {
  href: string;
  labelKey: SiteRailLabelKey;
};

export function normalizeSitePath(pathname: string | null | undefined): string {
  if (pathname == null) return "";
  return stripLocalePrefix(pathname);
}

function railIndex(labelKey: SiteRailLabelKey, sections: readonly SiteRailSection[]): number {
  return sections.findIndex((s) => s.labelKey === labelKey);
}

/**
 * Mobilā / sliežu izvēlne: `href` bez `/lv` — `next-intl` `Link` pats prefiksē (`applyPathnamePrefix`).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- API atstāts sekvences paplašināšanai
export function buildSiteRailSections(_normalizedPath: string): readonly SiteRailSection[] {
  /* Secība: Sākums → Pakalpojumi → Par PROVIN → Blogs → BUJ → Konsultācija (ja publiska) → B2B. */
  const out: SiteRailSection[] = [
    { href: "/", labelKey: "sakums" },
    { href: "/pakalpojumi", labelKey: "pakalpojumi" },
    { href: "/par-mums", labelKey: "kasSlapjasAizProvin" },
    { href: "/blogs", labelKey: "blogs" },
    { href: "/biezi-jautajumi", labelKey: "buj" },
  ];
  if (isProvinSelectPublic()) out.push({ href: `/#${PROVIN_SELECT_SECTION_ID}`, labelKey: "provinSelect" });
  out.push({ href: "/partneriem", labelKey: "b2b" });
  return out;
}

export function siteRailActiveFromHash(raw: string): number | null {
  const h = raw.replace(/^#/, "").toLowerCase();
  if (!h) return null;
  const sections = buildSiteRailSections("/");
  if (h === "home-hero" || h === "home-intro" || h === ORDER_SECTION_ID || h === "order-form") {
    return railIndex("sakums", sections);
  }
  /* Cena / vecais Audits / FAQ / kontakti enkuri — nav atsevišķas izvēlnes rindas. */
  if (h === "site-content" || h === "cena" || h === "paketes" || h === "biezi-jautajumi" || h === "kontakti") {
    return railIndex("sakums", sections);
  }
  if (h === PROVIN_SELECT_SECTION_ID || h === PROVIN_SELECT_FORM_HASH) {
    const idx = railIndex("provinSelect", sections);
    return idx >= 0 ? idx : null;
  }
  if (h.startsWith("kas-ir-iriss") || h.startsWith("kas-stav") || h === "par-mums") {
    return railIndex("kasSlapjasAizProvin", sections);
  }
  if (h === "pakalpojumi" || h.startsWith("pakalpojums-") || h === "paraugi" || h.startsWith("paraugs-")) {
    return railIndex("pakalpojumi", sections);
  }
  if (h === "blogs") {
    return railIndex("blogs", sections);
  }
  return null;
}

export function siteRailRouteActiveIndex(pathname: string | null | undefined): number | null {
  if (pathname == null) return null;
  const p = normalizeSitePath(pathname);
  const sections = buildSiteRailSections(p);
  if (p === "/pasutit") return railIndex("sakums", sections);
  if (p === "/pakalpojumi" || p === "/paraugi") return railIndex("pakalpojumi", sections);
  if (p === "/par-mums") return railIndex("kasSlapjasAizProvin", sections);
  if (p === "/blogs" || p.startsWith("/blogs/")) return railIndex("blogs", sections);
  if (p === "/biezi-jautajumi") return railIndex("buj", sections);
  if (p === "/vin-koda-parbaude") return railIndex("sakums", sections);
  if (p === "/partneriem" || p.startsWith("/partneriem/")) return railIndex("b2b", sections);
  return null;
}

/**
 * Vienkāršota „aktīvā” sadaļa izvēlnei (ceļš + hash; bez scroll pozīcijas).
 */
export function siteRailMenuActiveIndex(pathname: string | undefined, hash: string): number {
  const p = normalizeSitePath(pathname);
  const fromRoute = siteRailRouteActiveIndex(pathname);
  if (fromRoute !== null) return fromRoute;
  const fromHash = siteRailActiveFromHash(hash);
  if (fromHash !== null) return fromHash;
  if (p === "/" || p === "") return 0;
  return 0;
}
