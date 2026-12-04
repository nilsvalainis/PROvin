import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Atvērti CLS punkti (docs/audits/layout-shift.md, tabulas | Status | Atvērts).
 */
export const LAYOUT_SHIFT_KNOWN_DEBT_COUNT = 12;

const layoutShiftAuditMd = readFileSync(new URL("../docs/audits/layout-shift.md", import.meta.url), "utf8");

describe("layout-shift audit dokumentācija", () => {
  it("saskaita tikai atvērtos CLS (tabulas rinda Status | Atvērts)", () => {
    const open = [...layoutShiftAuditMd.matchAll(/\| \*\*Status\*\* \| Atvērts \|/g)];
    expect(open.length).toBe(LAYOUT_SHIFT_KNOWN_DEBT_COUNT);
  });
});

describe("layout-shift audit atvērts parāds (it.todo)", () => {
  it.todo(
    "CLS-001: Black Friday augšējā josla pēc hidratācijas (dokumenta plūsmā) - rezervēt 60px slotu vai SSR placeholder.",
  );
  it.todo(
    "CLS-002: Akcijas PromoPrice / PromoOmnibusLine pēc `nowMs` (hero, cenas, paketes) - rezervēt augstumu vai sinhronizēt SSR.",
  );
  it.todo("CLS-003: HeroOrderCardV6 «vienādas rindas» vs BF izkārtojums - «lēmums Claude/Nils».");
  it.todo("CLS-004: BF countdown tukšs līdz pirmajai sekundei - fiksēta platuma/augstuma vieta taimerim.");
  it.todo("CLS-005: Nav `scrollbar-gutter: stable` - vertikālā ritjosla parādās un saturs nobīdas (desktop).");
  it.todo("CLS-006: `body.style.overflow = hidden` (izvēlne, modāļi) bez gutter - horizontāla nobīde.");
  it.todo("CLS-007: ClientHydrationGate summas/datumi admin pasūtījumā (fallback «-» -> formatēts teksts).");
  it.todo("CLS-008: AdminPersistenceHealthBanner pēc `/api/admin/debug/persistence` - in-flow josla parādās.");
  it.todo("CLS-009: `app/admin/loading.tsx` skeleton vs reālā lapas struktūra - navigācijas CLS.");
  it.todo("CLS-010: IrissListingsLoginPanel VNC: gaidīšanas 36vh -> iframe 62vh.");
  it.todo("CLS-011: AdminDealerRefundDialog e-pasta preview: poga vs 420px iframe.");
  it.todo("CLS-012: BusinessPartnerLinkPage partnera logo `w-auto` bez width/height.");
});