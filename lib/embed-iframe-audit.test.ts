import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_CSP_ENFORCED } from "@/lib/csp";

/** Jāsaskan ar `docs/audits/embed-iframe.md` sadaļu «Atradumi (parāds)» un `it.todo` zemāk. */
export const EMBED_IFRAME_KNOWN_DEBT_COUNT = 18;

const AUDIT_PATH = new URL("../docs/audits/embed-iframe.md", import.meta.url);

const KNOWN_DEBT_IDS = [
  "EMB-001",
  "EMB-002",
  "EMB-003",
  "EMB-004",
  "EMB-005",
  "EMB-006",
  "EMB-007",
  "EMB-008",
  "EMB-009",
  "EMB-010",
  "EMB-011",
  "EMB-012",
  "EMB-013",
  "EMB-014",
  "EMB-015",
  "EMB-016",
  "EMB-017",
  "EMB-018",
] as const;

describe("embed / iframe audits (1. solis)", () => {
  it("audit doc contains every known debt id once", () => {
    const md = readFileSync(AUDIT_PATH, "utf8");
    expect(KNOWN_DEBT_IDS.length).toBe(EMBED_IFRAME_KNOWN_DEBT_COUNT);
    for (const id of KNOWN_DEBT_IDS) {
      expect(md).toContain(`### ${id}`);
    }
  });

  it("site framing policy blocks foreign embed of checkout and admin", () => {
    expect(SITE_CSP_ENFORCED).toContain("frame-ancestors 'self'");
  });

  it("partner embed script is a single public file under public/embed", () => {
    const js = readFileSync(new URL("../public/embed/provin-business.js", import.meta.url), "utf8");
    expect(js).toMatch(/data-provin-business/);
    expect(js).toMatch(/attachShadow/);
    expect(js).toMatch(/rel\s*=\s*["']noopener["']/);
  });

  it.todo("EMB-001: partner CSP / self-host Inter for provin-business embed");
  it.todo("EMB-002: idempotent provin-business.js boot when script tag is duplicated");
  it.todo("EMB-003: offline / font failure diagnostics for embed on partner pages");
  it.todo("EMB-004: document HTTPS-only partner listings (referer policy)");
  it.todo("EMB-005: analytics embed iframe host allowlist and referrerPolicy");
  it.todo("EMB-006: noVNC iframe hardening (sandbox / URL issuance)");
  it.todo("EMB-007: optional sandbox on public sample PDF lightbox iframe");
  it.todo("EMB-008: sandbox or safer PDF preview in IRISS FileModal");
  it.todo("EMB-009: UnifiedMileageIframe srcDoc fonts without Google Fonts CDN");
  it.todo("EMB-010: YouTube embed privacy posture (document accept)");
  it.todo("EMB-011: print iframe same-origin template safety review");
  it.todo("EMB-012: null opener after navigation in admin-open-window helpers");
  it.todo("EMB-013: ConsultationDetailWorkspace / DealerCheckDelivery opener cleanup");
  it.todo("EMB-014: noopener or opener=null on admin VIN scan popups");
  it.todo("EMB-015: align other admin srcDoc iframes with ReportPreview sandbox=\"\"");
  it.todo("EMB-016: postMessage origin contract when first iframe messaging is added");
  it.todo("EMB-017: staging embed snippet policy for B2B partners");
  it.todo("EMB-018: Turnstile + future CSP enforce compatibility");
});