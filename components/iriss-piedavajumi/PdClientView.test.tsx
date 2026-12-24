import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));
vi.mock("next/image", () => ({
  default: (props: { alt?: string; src?: unknown }) =>
    createElement("img", { alt: props.alt ?? "", src: typeof props.src === "string" ? props.src : "" }),
}));

import { PiedavajumiList, PiedavajumiRowMenu } from "@/components/admin/iriss-piedavajumi/PiedavajumiList";
import { IrissOfferPublicGallery } from "@/components/iriss-offer-public/IrissOfferPublicGallery";
import { PdClientView, pdGalleryUrlMap } from "@/components/iriss-piedavajumi/PdClientView";
import { PdStatusChip } from "@/components/iriss-piedavajumi/PdStatusChip";
import { buildIrissPdPublicView, irissPdHiddenBlockLabels, irissPdToListRow } from "@/lib/iriss-piedavajumi";
import type { IrissPdAuto1Blocks } from "@/lib/iriss-piedavajumi-auto1";
import { emptyIrissPiedavajums, IRISS_PD_STATUSES, type IrissPiedavajums } from "@/lib/iriss-piedavajumi-types";
import { renderHtml, renderText } from "@/lib/test-render";

const AT = "2026-10-26T10:00:00.000Z";
const NOW = Date.parse(AT);
const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const AUTO1: IrissPdAuto1Blocks = {
  paint: { zones: [{ id: "front", readings: [276], warning: true }, { id: "roof", readings: [106], warning: false }, { id: "rear", readings: [], warning: false }, { id: "left", readings: [], warning: false }, { id: "right", readings: [129], warning: true }], unassigned: [] },
  tech: [{ label: "Izlaiduma gads", value: "2010" }, { label: "Degvielas tips", value: "Diesel" }],
  equipment: [{ name: "Āķis", detail: "Detachable tow hitch" }],
  service: [{ label: "Servisa grāmata", value: "Available" }],
  inspection: [{ label: "Pēdējās TA datums", value: "12/06/2024" }],
  damage: [{ area: "exterior", damage: "Scratch", severity: "Length: <20mm", description: "Deep scratch - down to primer", quantity: "25", parts: "Hood (4)" }],
  vinData: Array.from({ length: 20 }, (_, i) => `VIN opcija ${i + 1}`),
};

function rec(over: Partial<IrissPiedavajums> = {}): IrissPiedavajums {
  const r = emptyIrissPiedavajums(ID, AT);
  return {
    ...r,
    number: 217,
    status: "sent",
    validUntil: "2026-11-02",
    vehicle: { ...r.vehicle, title: "Ford Transit Custom 2.0 L2H1", vin: "WF0YXXTTGYKA34521" },
    price: "12750",
    source: "auto1",
    sourceUrl: "https://www.auto1.com/en/app/merchant/car/DE48213",
    purchasePrice: "9980",
    internalNotes: "SLEPENA-PIEZIME",
    photos: [{ kind: "url", url: "https://img.auto1.com/photo.jpg" }],
    auto1: AUTO1,
    ...over,
  };
}

const src = (n: number, s: string) => `/p/d/TOKEN/foto/${n}${s === "full" ? "?s=full" : ""}`;

describe("Klienta skats (publiskā saite)", () => {
  it("rāda auto, cenu, termiņu un ieslēgtos Auto1 blokus; bojājumi pēc noklusējuma paslēpti", () => {
    const view = buildIrissPdPublicView(rec(), "link", NOW);
    const text = renderText(<PdClientView view={view} mode="link" token="tokentokentokentoken12" photoSrc={src} />).replace(/ /g, " ");
    expect(text).toContain("Ford Transit Custom 2.0 L2H1");
    expect(text).toContain("12 750 €");
    expect(text).toContain("līdz 02.11.2026");
    expect(text).toContain("Parametri");
    expect(text).not.toContain("Auto dati");
    expect(text).toContain("Ārpuses krāsas karte");
    expect(text).toContain("◐ 276 µm");
    expect(text).toContain("Izlaiduma gads");
    expect(text).toContain("Āķis");
    expect(text).toContain("Dati pēc VIN");
    expect(text).not.toContain("Bojājumu kopsavilkums");
    expect(text).not.toContain("Deep scratch");
  });

  it("nekad: avots, izsoles saite/CDN, iepirkuma cena, iekšējās piezīmes", () => {
    const html = renderHtml(<PdClientView view={buildIrissPdPublicView(rec(), "link", NOW)} mode="link" photoSrc={src} />);
    for (const secret of ["auto1.com", "DE48213", "9980", "SLEPENA", "Auto1"]) expect(html).not.toContain(secret);
    expect(html).toContain('src="/p/d/TOKEN/foto/0?s=full"');
  });

  it("PDF režīmā visi «Dati pēc VIN» bez «Rādīt vairāk»; saitē - pirmie 16 + poga", () => {
    const pdf = renderText(<PdClientView view={buildIrissPdPublicView(rec(), "pdf", NOW)} mode="pdf" photoSrc={src} />);
    expect(pdf).toContain("VIN opcija 20");
    expect(pdf).not.toContain("Rādīt visas");
    const link = renderText(<PdClientView view={buildIrissPdPublicView(rec(), "link", NOW)} mode="link" photoSrc={src} />);
    expect(link).not.toContain("VIN opcija 20");
    expect(link).toContain("Rādīt visas (20)");
  });

  it("admina priekšskatījums nosauc paslēptos blokus", () => {
    const row = rec();
    const text = renderText(
      <PdClientView
        view={buildIrissPdPublicView(row, "link", NOW)}
        mode="link"
        photoSrc={src}
        embedded
        showHiddenNote
        hiddenLabels={irissPdHiddenBlockLabels(row, "link")}
      />,
    );
    expect(text).toContain("Paslēpts (saite=OFF): Bojājumu kopsavilkums.");
    expect(text).toContain("Nekad: avots, saite, iepirkuma cena");
  });

  it("tukšu krāsas karti un tukšus blokus nerāda", () => {
    const empty: IrissPdAuto1Blocks = {
      paint: { zones: [{ id: "front", readings: [], warning: false }, { id: "roof", readings: [], warning: false }, { id: "rear", readings: [], warning: false }, { id: "left", readings: [], warning: false }, { id: "right", readings: [], warning: false }], unassigned: [] },
      tech: [],
      equipment: [],
      service: [],
      inspection: [],
      damage: [],
      vinData: [],
    };
    const text = renderText(<PdClientView view={buildIrissPdPublicView(rec({ auto1: empty }), "link", NOW)} mode="link" photoSrc={src} />);
    expect(text).not.toContain("Ārpuses krāsas karte");
    expect(text).not.toContain("Tehniskie dati");
    expect(text).not.toContain("Dati pēc VIN");
    expect(text).toContain("Parametri");
  });
});

describe("Statusu čipi un saraksts", () => {
  it("visi 7 statusi ar LV tekstu (20.11: + «Atcelts»)", () => {
    const text = IRISS_PD_STATUSES.map((s) => renderText(<PdStatusChip status={s} />));
    expect(text).toEqual(["Pieprasīts", "Melnraksts", "Nosūtīts", "Apstiprināts", "Noraidīts", "Beidzies termiņš", "Atcelts"]);
  });

  it("saraksts: darbība pēc statusa un beigušais rāda «Jauns uz šī bāzes»", () => {
    const rows = [
      irissPdToListRow(rec({ status: "requested", number: 1, id: "11111111-1111-4111-8111-111111111111" })),
      irissPdToListRow(rec({ status: "sent", number: 2, id: "22222222-2222-4222-8222-222222222222", validUntil: "2026-10-20" })),
      irissPdToListRow(rec({ status: "approved", number: 3, id: "33333333-3333-4333-8333-333333333333", approvedOrderId: "44444444-4444-4444-8444-444444444444" })),
    ];
    const html = renderHtml(<PiedavajumiList rows={rows} nowMs={NOW} storeEnabled loadError="" />);
    const text = renderText(<PiedavajumiList rows={rows} nowMs={NOW} storeEnabled loadError="" />);
    expect(text).toContain("3 piedāvājumi");
    expect(text).toContain("Aizpildīt");
    expect(text).toContain("Jauns uz šī bāzes");
    expect(text).toContain("Beidzies termiņš");
    expect(html).toContain('href="/admin/iriss/pasutijumi/44444444-4444-4444-8444-444444444444"');
    // 02.12: avots un Auto1 dati vienā žetonā.
    expect(text).toContain("Auto1 ✓");
    expect(text).not.toContain("✓ Auto1 dati ielasīti");
  });

  it("«···» ir visi rindas dati un dzēšana; bez tiesības dzēst - rindas nav", () => {
    const row = irissPdToListRow(rec({ status: "sent", number: 2, client: { ...rec().client, name: "Anna Paraudziņa" } }));
    const props = { row, status: "sent" as const, staff: false, action: { label: "Kopēt saiti", run: "copy" as const }, busy: false, copied: false, onRun: () => undefined, onDelete: () => undefined };
    const text = renderText(<PiedavajumiRowMenu {...props} canDelete />);
    for (const label of ["Kopēt saiti", "Atvērt", "Nosūtīts", "Anna Paraudziņa", "Auto1 ✓", "PD-0002", "WF0YXXTTGYKA34521", "Dzēst"]) expect(text, label).toContain(label);
    expect(renderText(<PiedavajumiRowMenu {...props} canDelete={false} />)).not.toContain("Dzēst");
    expect(renderText(<PiedavajumiRowMenu {...props} copied canDelete />)).toContain("Saite nokopēta");
  });

  it("bez auto: piesaistītajam pasūtījumam meklētais auto virsrakstā un numurs blakus; nepiesaistītam - numurs; bez foto - siluets", () => {
    const base = { status: "requested" as const, photos: [], vehicle: { ...rec().vehicle, title: "", vin: "" } };
    const orderId = "44444444-4444-4444-8444-444444444444";
    const rows = [
      irissPdToListRow(rec({ ...base, number: 16, client: { ...rec().client, orderId } })),
      irissPdToListRow(rec({ ...base, number: 17, id: "22222222-2222-4222-8222-222222222222" })),
    ];
    const el = <PiedavajumiList rows={rows} nowMs={NOW} storeEnabled loadError="" wantedByOrder={{ [orderId]: "BMW X3" }} />;
    const html = renderHtml(el);
    expect(html).toContain('aria-label="Darbības: Meklē: BMW X3"');
    expect(html).toContain('aria-label="Darbības: PD-0017"');
    expect(renderText(el)).toContain("PD-0016");
    expect(html.match(/viewBox="0 0 120 90"/g)).toHaveLength(2);
  });

  it("tukšs saraksts", () => {
    expect(renderText(<PiedavajumiList rows={[]} nowMs={NOW} storeEnabled loadError="" />)).toContain("Vēl nav neviena piedāvājuma.");
  });
});

describe("Klienta skats: servera/klienta robeža", () => {
  /** Atrod elementu pēc komponentes un atgriež tā props (PdClientView ir servera komponente - izsaucam kā funkciju). */
  function findProps(node: unknown, type: unknown): Record<string, unknown> | null {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const child of node) {
        const hit = findProps(child, type);
        if (hit) return hit;
      }
      return null;
    }
    const el = node as { type?: unknown; props?: Record<string, unknown> };
    if (el.type === type && el.props) return el.props;
    return el.props ? findProps(el.props.children, type) : null;
  }

  function hasFunction(value: unknown): boolean {
    if (typeof value === "function") return true;
    if (!value || typeof value !== "object") return false;
    return Object.values(value).some(hasFunction);
  }

  it("galerijai nodod tikai virknes (produkcijā funkcijas lauza /p/d ar 500)", () => {
    const view = buildIrissPdPublicView(rec({ photos: [{ kind: "url", url: "https://a/1.jpg" }, { kind: "url", url: "https://a/2.jpg" }] }), "link", NOW);
    const tree = PdClientView({ view, mode: "link", token: "tokentokentokentoken12", photoSrc: src });
    const props = findProps(tree, IrissOfferPublicGallery);
    expect(props).not.toBeNull();
    expect(hasFunction(props)).toBe(false);
    expect(props?.urlMap).toEqual({
      thumb: { "0": "/p/d/TOKEN/foto/0", "1": "/p/d/TOKEN/foto/1" },
      full: { "0": "/p/d/TOKEN/foto/0?s=full", "1": "/p/d/TOKEN/foto/1?s=full" },
    });
  });

  it("pdGalleryUrlMap: viens URL katram foto", () => {
    expect(pdGalleryUrlMap(0, src)).toEqual({ thumb: {}, full: {} });
    expect(pdGalleryUrlMap(1, src).full["0"]).toBe("/p/d/TOKEN/foto/0?s=full");
  });
});
