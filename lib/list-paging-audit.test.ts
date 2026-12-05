import { describe, it, expect } from "vitest";
import { patchAdminOrdersListSearchParams } from "@/lib/admin-orders-list-url";
import { compareIsoDateTimeWithId } from "@/lib/list-sort";
import { sortIrissPasutijumiListRows } from "@/lib/iriss-pasutijumi-list-sort";
import { compareIrissScanRowsByUpdatedDesc } from "@/lib/iriss-scan-list-order";

/**
 * Reģistrs lapošanas/kārtošanas audita parādām (docs/audits/list-paging-sorting.md).
 */
export const LIST_PAGING_KNOWN_DEBT_COUNT = 21;

const OPEN_FINDING_IDS = [
  "PG-001",
  "PG-002",
  "PG-003",
  "PG-004",
  "PG-006",
  "PG-007",
  "PG-008",
  "PG-011",
  "PG-012",
  "PG-013",
  "PG-014",
  "PG-015",
  "PG-016",
  "PG-017",
  "PG-019",
  "PG-020",
  "PG-021",
  "PG-022",
  "PG-023",
  "PG-024",
  "PG-025",
] as const;

describe("list-paging-sorting audit registry", () => {
  it("saskaņo atvērto parādu skaitu ar reģistru", () => {
    expect(OPEN_FINDING_IDS.length).toBe(LIST_PAGING_KNOWN_DEBT_COUNT);
  });

  it("PG-005: PRO meklēšana saglabā limit URL", () => {
    const p = patchAdminOrdersListSearchParams("limit=150&q=audi", { q: "ZZ999ZZTESTVIN001" });
    expect(p.get("limit")).toBe("150");
  });

  it("PG-009: IRISS createdAt kārtošana stabila (id)", () => {
    const iso = "2025-01-01T00:00:00.000Z";
    const sorted = sortIrissPasutijumiListRows(
      [
        { id: "ord_b", createdAt: iso, brandModel: "A", totalBudget: "" } as never,
        { id: "ord_a", createdAt: iso, brandModel: "A", totalBudget: "" } as never,
      ],
      "created_desc",
    );
    expect(sorted.map((r) => r.id)).toEqual(["ord_a", "ord_b"]);
  });

  it("PG-010: budžeta kārtošanai ir sekundārais kritērijs", () => {
    const sorted = sortIrissPasutijumiListRows(
      [
        { id: "ord_b", createdAt: "2025-01-01T00:00:00.000Z", brandModel: "Zotye", totalBudget: "5000" } as never,
        { id: "ord_a", createdAt: "2025-01-01T00:00:00.000Z", brandModel: "Audi", totalBudget: "5000" } as never,
      ],
      "budget_asc",
    );
    expect(sorted[0]!.id).toBe("ord_a");
  });

  it("PG-018: radars updatedAt kārtošana stabila (id)", () => {
    const t = "2024-05-05T00:00:00.000Z";
    expect(
      compareIrissScanRowsByUpdatedDesc({ id: "scan_b", updatedAt: t } as never, { id: "scan_a", updatedAt: t } as never),
    ).toBeGreaterThan(0);
    expect(compareIsoDateTimeWithId(t, t, "a", "b", "desc")).toBeLessThan(0);
  });

  it.todo("PG-001: PRO dashboard nelādē visu listAdminOrders() vienā SSR");
  it.todo("PG-002: Stripe indeksa refresh nepaliek aiz 80×100 lapas bez brīdinājuma");
  it.todo("PG-003: aktīvie PRO pasūtījumi ievēro dokumentēto lapošanas politiku");
  it.todo("PG-004: orders/export atbalsta apjoma robežu vai async eksportu");
  it.todo("PG-006: krāsu/ingest filtri un skaitītāji atbilst pilnai kopai vai dokumentētai porcijai");
  it.todo("PG-007: badge/unread ceļi nelieto pilnu listAdminOrders katrā pieprasījumā");
  it.todo("PG-008: IRISS pasūtījumu saraksts ar lapošanu, ne pilnu SSR masīvu");
  it.todo("PG-011: drag-reorder režīmā DOM nepārsniedz dokumentēto loga izmēru");
  it.todo("PG-012: IRISS filtri/sort kritiskie lauki atjaunojami no URL");
  it.todo("PG-013: Autoparks saraksts ar porciju vai virtualizāciju");
  it.todo("PG-014: Autoparks process kārtošana dokumentēta vai kārto statusChangedAt");
  it.todo("PG-015: pavadzīmes ar skata lapošanu");
  it.todo("PG-016: piedāvājumi ar porciju kā pasūtījumi");
  it.todo("PG-017: radars ar loga porciju");
  it.todo("PG-019: loģistika ielādē aktīvo kopu, ne visus orders.json");
  it.todo("PG-020: ātro vērtējumu saraksts ļauj sasniegt visus listListingPeeks ierakstus");
  it.todo("PG-021: ātro vērtējumu VIN skaits bez pilna listPaidCheckoutSessions");
  it.todo("PG-022: change-history GET ar limit/cursor");
  it.todo("PG-023: B2B partneri ar lapošanu pie augsta skaita");
  it.todo("PG-024: google-sessions audit/sessions lapošana UI");
  it.todo("PG-025: sludinājumu virtualizācijas šablons pārņemts citur (regresijas tests)");
});