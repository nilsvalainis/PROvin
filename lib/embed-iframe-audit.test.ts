import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_CSP_ENFORCED } from "@/lib/csp";

/** Atlikušie `it.todo` (lēmums Claude/Nils vai ārpus 2. solis). Jāsaskan ar audita «Atlikts» sarakstu. */
export const EMBED_IFRAME_KNOWN_DEBT_COUNT = 14;

const AUDIT_PATH = new URL("../docs/audits/embed-iframe.md", import.meta.url);

const OPEN_DEBT_IDS = [
  "EMB-001",
  "EMB-003",
  "EMB-004",
  "EMB-005",
  "EMB-006",
  "EMB-007",
  "EMB-008",
  "EMB-009",
  "EMB-010",
  "EMB-011",
  "EMB-015",
  "EMB-016",
  "EMB-017",
  "EMB-018",
] as const;

describe("embed / iframe audits", () => {
  it("audit doc lists open debt ids for todos", () => {
    const md = readFileSync(AUDIT_PATH, "utf8");
    expect(OPEN_DEBT_IDS.length).toBe(EMBED_IFRAME_KNOWN_DEBT_COUNT);
    for (const id of OPEN_DEBT_IDS) {
      expect(md).toContain(`### ${id}`);
    }
  });

  it("site framing policy blocks foreign embed of checkout and admin", () => {
    expect(SITE_CSP_ENFORCED).toContain("frame-ancestors 'self'");
  });

  it("partner embed script uses Shadow DOM, noopener, and idempotent boot", () => {
    const js = readFileSync(new URL("../public/embed/provin-business.js", import.meta.url), "utf8");
    expect(js).toMatch(/data-provin-business/);
    expect(js).toMatch(/attachShadow/);
    expect(js).toMatch(/rel\s*=\s*["']noopener["']/);
    expect(js).toMatch(/__PROVIN_BUSINESS_BOOTED/);
  });

  it("admin open-window helpers detach opener after navigate or writeHtml", () => {
    const src = readFileSync(new URL("./admin-open-window.ts", import.meta.url), "utf8");
    expect(src).toMatch(/export function detachOpener/);
    expect(src).toMatch(/detachOpener\(popup\)/);
  });

  it("admin VIN import reuses named window with noopener and noreferrer", () => {
    const src = readFileSync(new URL("../components/admin/AdminOrderVinScanCard.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/window\.open\(row\.openUrl, "provin-vin-scan", "noopener,noreferrer"\)/);
  });

  it("dealer delivery and consultation print detach opener on child window", () => {
    const delivery = readFileSync(new URL("../components/admin/AdminDealerCheckDelivery.tsx", import.meta.url), "utf8");
    const consult = readFileSync(
      new URL("../components/admin/ConsultationDetailWorkspace.tsx", import.meta.url),
      "utf8",
    );
    expect(delivery).toMatch(/detachOpener\(w\)/);
    expect(consult).toMatch(/detachOpener\(w\)/);
  });

  it("YouTube embeds send strict-origin-when-cross-origin referrer to third parties", () => {
    const yt = readFileSync(new URL("../components/IrissYoutubePreview.tsx", import.meta.url), "utf8");
    const about = readFileSync(new URL("../components/about/AboutB41.tsx", import.meta.url), "utf8");
    expect(yt).toMatch(/referrerPolicy="strict-origin-when-cross-origin"/);
    expect(about).toMatch(/referrerPolicy="strict-origin-when-cross-origin"/);
  });

  it("hidden print iframe has an accessible title", () => {
    const src = readFileSync(new URL("../components/admin/iriss-autoparks-v2/PrintButton.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/setAttribute\("title", "Druka"\)/);
  });

  it.todo("lēmums Claude/Nils: EMB-001 partner CSP / self-host Inter (sk. PR #1744)");
  it.todo("lēmums Claude/Nils: EMB-003 offline / font failure diagnostics on partner pages");
  it.todo("lēmums Claude/Nils: EMB-004 document HTTPS-only partner listings");
  it.todo("lēmums Claude/Nils: EMB-005 analytics embed iframe host allowlist and referrerPolicy");
  it.todo("lēmums Claude/Nils: EMB-006 noVNC iframe hardening");
  it.todo("lēmums Claude/Nils: EMB-007 optional sandbox on public sample PDF lightbox");
  it.todo("lēmums Claude/Nils: EMB-008 sandbox or safer PDF preview in IRISS FileModal");
  it.todo("lēmums Claude/Nils: EMB-009 UnifiedMileageIframe fonts without Google CDN");
  it.todo("lēmums Claude/Nils: EMB-010 YouTube embed policy beyond referrerPolicy");
  it.todo("lēmums Claude/Nils: EMB-011 print iframe same-origin template safety review");
  it.todo("lēmums Claude/Nils: EMB-015 align UnifiedMileage srcDoc sandbox without layout change");
  it.todo("lēmums Claude/Nils: EMB-016 postMessage origin contract when messaging is added");
  it.todo("lēmums Claude/Nils: EMB-017 staging embed snippet policy for B2B partners");
  it.todo("lēmums Claude/Nils: EMB-018 Turnstile + future CSP enforce compatibility");
});