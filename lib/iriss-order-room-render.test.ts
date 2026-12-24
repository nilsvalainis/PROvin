import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({
  Barlow: () => ({ className: "font-barlow", style: { fontFamily: "Barlow" } }),
}));
import { IrissOrderMatchBoundary, IrissOrderMatchFallback } from "@/components/admin/IrissOrderMatchBoundary";
import { IrissOrderRoom } from "@/components/admin/IrissOrderRoom";
import { IrissMarketplaceLoadPanel } from "@/components/admin/IrissMarketplaceLoadPanel";
import { HitDetails, HitFooter } from "@/components/admin/iriss-order/HitDetails";
import { defaultIrissListPrefs } from "@/lib/iriss-listings-operator-prefs";
import { orderRoomMatchProps } from "@/lib/iriss-listing-match-store";
import { normalizeIrissListingMatchState } from "@/lib/iriss-listing-match";
import {
  coerceIrissDuplicatesByListing,
  coerceIrissHitStatusMap,
  irissHitStatusIsUnset,
  irissHitStatusOf,
} from "@/lib/iriss-order-room-match-props";
import type { IrissOrderRoomHit } from "@/lib/iriss-order-room";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { duplicateMapForListings, type IrissVinAnchor } from "@/lib/iriss-vin-duplicates";

const fixtures = JSON.parse(readFileSync(path.join(process.cwd(), "lib/iriss-order-room-render.fixtures.json"), "utf8")) as {
  listingMatches: Record<string, unknown>;
  vinAnchors: Record<string, unknown>;
};

const VIN = "WBA12345678901234";

function hit(partial: Partial<IrissOrderRoomHit> & Pick<IrissOrderRoomHit, "id">): IrissOrderRoomHit {
  return {
    platform: "auto1",
    externalId: partial.id,
    detailUrl: "",
    orderIds: ["order-1"],
    title: "Audi A6",
    year: "2014",
    firstRegistration: "2014-05",
    mileageKm: 180000,
    fuel: "diesel",
    transmission: "automatic",
    powerKw: "230",
    color: "melna",
    bodyType: "avant",
    imageUrl: "",
    imageUrls: [],
    imageCount: 0,
    vin: VIN,
    price: 14900,
    priceStart: null,
    priceMinimal: null,
    priceCurrent: null,
    priceBuyNow: null,
    priceEstimate: null,
    priceTotal: null,
    stockNumber: "",
    auctionId: "",
    auctionStage: "",
    auctionStartAt: "",
    auctionEndAt: "",
    countryCode: "",
    vatNote: "",
    change: "unchanged",
    firstSeenAt: "",
    lastSeenAt: "",
    location: "",
    priceHistory: [],
    ...partial,
  };
}

/** Tā pati izvēle kā `parseAnchors` failā `_vin-anchors.json`. Vecs masīvs un tukšs href paliek ārā. */
function anchorsFromFile(raw: unknown): IrissVinAnchor[] {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return [];
  const anchors = (raw as { anchors?: unknown }).anchors;
  if (!Array.isArray(anchors)) return [];
  const out: IrissVinAnchor[] = [];
  for (const item of anchors) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const vin = typeof row.vin === "string" ? row.vin.trim() : "";
    const orderId = typeof row.orderId === "string" ? row.orderId.trim() : "";
    const label = typeof row.label === "string" ? row.label.trim() : "";
    const href = typeof row.href === "string" ? row.href.trim() : "";
    const kind = row.kind === "offer" || row.kind === "order" ? row.kind : null;
    if (!vin || !orderId || !label || !kind) continue;
    const offerId = typeof row.offerId === "string" ? row.offerId.trim() : "";
    out.push({ vin, kind, orderId, label, href, ...(offerId ? { offerId } : {}) });
  }
  return out;
}

function room(extra: Record<string, unknown> = {}) {
  const { rec: recPatchRaw, ...rest } = extra;
  const recPatch =
    recPatchRaw && typeof recPatchRaw === "object" && !Array.isArray(recPatchRaw)
      ? (recPatchRaw as Record<string, unknown>)
      : {};
  const rec = {
    ...emptyIrissPasutijums("order-1", "2026-10-15T11:31:00.000Z"),
    brandModel: "Audi A6",
    phone: "+37120000000",
    transmission: "automatic",
    ...recPatch,
  };
  return createElement(IrissOrderRoom, {
    rec,
    hits: [hit({ id: "listing-1" })],
    dismissedHitIds: [],
    listingsCache: "on",
    busy: false,
    orderPdfBusy: false,
    saveMsg: null,
    orderPdfRetryOpen: false,
    phoneWarning: null,
    vinWarning: null,
    canCall: true,
    canEmail: true,
    conflict: null,
    deleted: false,
    onPatch: () => {},
    onPatchRecord: () => {},
    onInactiveReason: () => {},
    onSetStatus: () => {},
    onSave: async () => ({ ok: true as const }),
    onPdf: () => {},
    onRetryPdf: () => {},
    onDismissPdfRetry: () => {},
    onCall: () => {},
    onWhatsappText: () => {},
    onAppendNote: () => {},
    onCreateOffer: () => {},
    onEditOffer: () => {},
    onPrepareOffer: () => {},
    onOpenOfferPdf: () => {},
    onRestore: () => {},
    onDeleteOrder: () => {},
    initialTab: "search",
    ...rest,
  } as never);
}

async function renderHtml(node: ReactNode): Promise<{ html: string; errors: unknown[] }> {
  const errors: unknown[] = [];
  const stream = await renderToReadableStream(node, {
    onError(error) {
      errors.push(error);
    },
  });
  await stream.allReady;
  return { html: await new Response(stream).text(), errors };
}

/** Sludinājumu skats atvērts, rinda redzama. */
function assertOrderStaysOpen(html: string) {
  expect(html).toContain('data-iriss-order-room="search"');
  expect(html).toContain('data-listing-row="listing-1"');
}

/** Viena sludinājuma lapa (no apakšas) - serverī portāla nav, tāpēc saturs atsevišķi. */
function details(over: Record<string, unknown> = {}) {
  const h = (over.hit as IrissOrderRoomHit | undefined) ?? hit({ id: "listing-1" });
  const noop = () => {};
  return createElement(
    "div",
    null,
    createElement(HitDetails, {
      rec: { ...emptyIrissPasutijums("order-1", "2026-10-15T11:31:00.000Z"), brandModel: "Audi A6", transmission: "automatic" },
      budget: 20000, prefs: defaultIrissListPrefs(), nowMs: Date.parse("2026-10-15T12:00:00.000Z"), fav: false, dismissed: false, status: "skatits", statusUnset: true, duplicates: [], searchHref: "/admin/iriss/sludinajumi",
      onStatus: noop, onStatusRestored: noop, onToggleFav: noop, onHidden: noop,
      ...over, hit: h,
    } as never),
    createElement(HitFooter, { hit: h, onPrepareOffer: noop }),
  );
}

describe("iriss match props", () => {
  it("does not use `in` on a null status map", () => {
    const hitStatus = null;
    expect(() => {
      "listing-1" in (hitStatus as unknown as object);
    }).toThrow(TypeError);
    expect(irissHitStatusIsUnset(null, "listing-1")).toBe(true);
    expect(irissHitStatusIsUnset(undefined, "listing-1")).toBe(true);
    expect(irissHitStatusOf(null, "listing-1")).toBe("skatits");
    expect(coerceIrissHitStatusMap(null)).toEqual({});
    expect(coerceIrissDuplicatesByListing(null)).toEqual({});
    expect(coerceIrissDuplicatesByListing(undefined)).toEqual({});
  });

  it("drops empty duplicate keys and hrefs", () => {
    const links = coerceIrissDuplicatesByListing({
      "listing-1": [
        { key: "", href: "", label: "tukšs", kind: "listing" },
        null,
        { key: "", href: "/admin/iriss/pasutijumi/order-9", label: "Cits", kind: "order", orderId: "order-9" },
      ],
    });
    expect(links["listing-1"]).toEqual([
      {
        key: "/admin/iriss/pasutijumi/order-9",
        kind: "order",
        label: "Cits",
        href: "/admin/iriss/pasutijumi/order-9",
        orderId: "order-9",
      },
    ]);
  });
});

describe("IrissOrderRoom render", () => {
  it("sludinājuma lapā ir saite uz izsoli, cena, budžets, visi statusi un darbības", async () => {
    const { html, errors } = await renderHtml(details({ hit: hit({ id: "listing-1", detailUrl: "https://www.auto1.com/en/auction/example", priceCurrent: 14900 }) }));
    expect(errors).toEqual([]);
    expect(html).toContain('href="https://www.auto1.com/en/auction/example" target="_blank" rel="noopener"');
    for (const label of ["Atvērt izsolē", "Sagatavot piedāvājumu", "Klienta budžets", "Maks. solījums", "Kopējās izmaksas", "Statuss", "Interesants", "Noraidīts", "Saglabāt", "Neder", "Atvērt meklētājā"]) expect(html, label).toContain(label);
    expect(html).not.toMatch(/\u2014|\u2013/);
  });

  it("sākumā stingrais filtrs izslēgts: pielaidē esošais redzams ar novirzi, ārpus kritērijiem - vienā rindā beigās", async () => {
    const { html, errors } = await renderHtml(
      room({
        initialTab: "search",
        rec: { brandModel: "Audi A6", productionYears: "2018-2021", maxMileage: "150000", transmission: "" },
        hits: [
          hit({ id: "ieksa", title: "Audi A6 iekšā", year: "2019", firstRegistration: "2019-05", mileageKm: 120000, vin: "" }),
          hit({ id: "pielaide", title: "Audi A6 pielaidē", year: "2019", firstRegistration: "2019-05", mileageKm: 158000, vin: "" }),
          hit({ id: "arpus", title: "Audi A6 ārpus", year: "2009", firstRegistration: "2009-05", mileageKm: 320000, vin: "" }),
        ],
      }),
    );
    expect(errors).toEqual([]);
    expect(html).toContain("Audi A6 iekšā");
    expect(html).toContain("km +8 000");
    expect(html.indexOf("Audi A6 iekšā")).toBeLessThan(html.indexOf("Audi A6 pielaidē"));
    expect(html).not.toContain("Audi A6 ārpus");
    expect(html).toContain("Paslēpts 1 auto ārpus kritērijiem");
  });

  it("ar roku statusots auto ārpus kritērijiem paliek sarakstā", async () => {
    const { html } = await renderHtml(
      room({
        initialTab: "search",
        rec: { brandModel: "Audi A6", productionYears: "2018-2021", maxMileage: "150000", transmission: "" },
        hits: [hit({ id: "arpus", title: "Audi A6 ārpus", year: "2009", firstRegistration: "2009-05", mileageKm: 320000, vin: "" })],
        initialHitStatus: { arpus: "interesants" },
      }),
    );
    expect(html).toContain("Audi A6 ārpus");
    expect(html).not.toContain("ārpus kritērijiem");
  });

  it("opens the search tab when match props are null", async () => {
    const { html, errors } = await renderHtml(room({ initialHitStatus: null, duplicatesByListing: null, initialTab: "search" }));
    expect(errors).toEqual([]);
    assertOrderStaysOpen(html);
    for (const label of ["Jauni", "Saglabāti", "Piedāvāti", "Neder", "Cena kritusies", "Cena kāpusi", "Filtri un ielāde"]) expect(html, label).toContain(label);
    expect(html).not.toMatch(/\u2014|\u2013/);
  });

  it("tirgus ielādes panelis paskaidro automātisko ielādi", async () => {
    const { html } = await renderHtml(createElement(IrissMarketplaceLoadPanel, { orderId: "order-1" }));
    expect(html).toContain("mobile.de ielādējas automātiski katru dienu 9:00");
  });

  it("komunikācijā ir saziņa, šabloni, atzīmes un filtri; piedāvājumos - abi izveides ceļi", async () => {
    const comm = await renderHtml(room({ initialTab: "communication", rec: { email: "anna@example.test" } }));
    expect(comm.errors).toEqual([]);
    for (const label of ["WhatsApp", "E-pasts", "Ziņa vai piezīme", "Šabloni", "Atzīmēt saziņu", "Visi"]) expect(comm.html, label).toContain(label);
    const offers = await renderHtml(room({ initialTab: "offers" }));
    for (const label of ["Izveidot piedāvājumu", "Jauns piedāvājums bez klienta datiem", "Sludinājumu saites"]) expect(offers.html, label).toContain(label);
  });

  it("Pārskatā rindas ar vērtībām un pilns ceļš uz pārējo", async () => {
    const { html, errors } = await renderHtml(
      room({
        initialTab: "overview",
        onReadLink: () => {},
        rec: { totalBudget: "9000", clientFirstName: "Anna", listingLinkAuto1: ["https://www.auto1.com/en/app/merchant/cars?manufacturer=AUDI"] },
      }),
    );
    expect(errors).toEqual([]);
    const text = html.replace(/<[^>]+>/g, " ").replace(/[\s\u00a0]+/g, " ");
    expect(text).toContain("Audi A6");
    expect(text).toContain("līdz 9 000 €");
    expect(text).toMatch(/Sludinājumi 1 /);
    expect(text).toContain("Trūkst");
    for (const label of ["Meklējam", "Piedāvāts", "Rezervēts", "Ceļā", "Pārdots"]) expect(text).toContain(label);
    for (const label of ["Izveidot piedāvājumu", "Komunikācija", "Dokumenti un foto", "Sludinājumu saites", "Statuss un vēsture", "Meklēt jaunus sludinājumus"]) expect(text).toContain(label);
    expect(html).toContain('aria-label="Zvanīt"');
    expect(html).toContain('aria-label="WhatsApp"');
    // Saišu saraksti atveras savā sadaļā.
    expect(html).not.toContain("Nolasīt");
    expect(text).not.toMatch(/PROVIN/i);
  });

  it("lists generated documents newest first", async () => {
    const { html, errors } = await renderHtml(
      room({
        initialTab: "documents",
        rec: {
          generatedDocuments: [
            {
              id: "d-new",
              kind: "cost_estimate",
              name: "tame.pdf",
              mimeType: "application/pdf",
              size: 2048,
              createdAt: "2026-10-17T12:00:00.000Z",
              blobPath: "docs/d-new.pdf",
            },
            {
              id: "d-old",
              kind: "contract",
              name: "ligums.pdf",
              mimeType: "application/pdf",
              size: 1024,
              createdAt: "2026-10-01T12:00:00.000Z",
              blobPath: "docs/d-old.pdf",
            },
          ],
        },
      }),
    );
    expect(errors).toEqual([]);
    expect(html).toContain("tame.pdf");
    expect(html).toContain("ligums.pdf");
    expect(html).toContain("Izmaksu tāme");
    expect(html).toContain("Pasūtījuma līgums");
    expect(html).toContain("generated-document/d-new");
    expect(html).toContain("Pievienot failus");
    expect(html.indexOf("tame.pdf")).toBeLessThan(html.indexOf("ligums.pdf"));
  });

  it("keeps a valid duplicate and drops an empty href", async () => {
    const links = [
      { key: "", href: "", label: "tukšs", kind: "listing" },
      { key: "", href: "/admin/iriss/pasutijumi/order-9", label: "Cits", kind: "order" },
    ];
    const row = await renderHtml(room({ duplicatesByListing: { "listing-1": links } }));
    assertOrderStaysOpen(row.html);
    expect(row.html).toContain("Dublikāts");
    const { html, errors } = await renderHtml(details({ duplicates: links }));
    expect(errors).toEqual([]);
    expect(html).toContain('href="/admin/iriss/pasutijumi/order-9"');
    expect(html).not.toContain('href=""');
    expect(html).not.toContain("tukšs");
  });

  it.each(["valid", "empty", "partial", "old"] as const)("renders listing-matches and vin-anchors shape %s", async (name) => {
    const state = normalizeIrissListingMatchState(fixtures.listingMatches[name]);
    const anchors = anchorsFromFile(fixtures.vinAnchors[name]);
    const duplicatesByListing = duplicateMapForListings(
      [{ id: "listing-1", vin: VIN, title: "Audi A6", platform: "auto1" }],
      anchors,
      "order-1",
    );
    const props = orderRoomMatchProps(state, "order-1", duplicatesByListing);
    if (name === "valid") {
      expect(props.hitStatus["listing-1"]).toBe("jauns");
      expect(props.duplicates["listing-1"]?.some((link) => link.label === "Cits klients: Audi A6")).toBe(true);
    } else {
      expect(props.hitStatus).toEqual({});
      expect(props.duplicates).toEqual({});
    }
    const { html, errors } = await renderHtml(
      room({
        initialHitStatus: props.hitStatus,
        duplicatesByListing: props.duplicates,
        initialTab: "search",
      }),
    );
    expect(errors).toEqual([]);
    assertOrderStaysOpen(html);
    if (name === "valid") {
      expect(html).toContain("Dublikāts");
      expect(html).toContain("Audi A6, jauns,");
    } else {
      expect(html).not.toContain("Dublikāts");
      expect(html).not.toContain(", jauns,");
    }
  });

  it("treats raw empty, partial and old JSON as empty maps", async () => {
    for (const name of ["empty", "partial", "old"] as const) {
      const { html, errors } = await renderHtml(
        room({
          initialHitStatus: fixtures.listingMatches[name],
          duplicatesByListing: fixtures.vinAnchors[name],
          hits: null,
          initialTab: "search",
        }),
      );
      expect(errors).toEqual([]);
      expect(html).toContain('data-iriss-order-room="search"');
      expect(html).toContain("Šajā statusā nav sludinājumu.");
    }
  });

  it("shows the match fallback when a hit field is not a string", async () => {
    const broken = hit({ id: "listing-1", transmission: 12 as unknown as string });
    const list = await renderHtml(room({ hits: [broken], initialHitStatus: { "listing-1": "jauns" }, initialTab: "search" }));
    expect(list.errors).toEqual([]);
    assertOrderStaysOpen(list.html);
    const { html, errors } = await renderHtml(details({ hit: broken }));
    expect(errors).toEqual([]);
    expect(html).toContain("Atbilstības dati nav pieejami.");
    expect(html).toContain("Sagatavot piedāvājumu");
  });

  it("switches the match boundary to the safe fallback", async () => {
    expect(IrissOrderMatchBoundary.getDerivedStateFromError(new TypeError("in"))).toEqual({ failed: true });
    const failed = IrissOrderMatchBoundary.prototype.render.call({
      state: { failed: true },
      props: { children: createElement("span", null, "secret-match") },
    });
    const open = IrissOrderMatchBoundary.prototype.render.call({
      state: { failed: false },
      props: { children: createElement("span", null, "match-ok") },
    });
    const failedHtml = await renderHtml(
      createElement(
        "div",
        null,
        createElement("button", { type: "button" }, "Zvanīt"),
        createElement("button", { type: "button" }, "WhatsApp"),
        failed,
        createElement("button", { type: "button" }, "Sagatavot piedāvājumu"),
      ),
    );
    expect(failedHtml.errors).toEqual([]);
    expect(failedHtml.html).toContain("Atbilstības dati nav pieejami.");
    expect(failedHtml.html).not.toContain("secret-match");
    expect(failedHtml.html).toContain("Zvanīt");
    expect(failedHtml.html).toContain("WhatsApp");
    expect(failedHtml.html).toContain("Sagatavot piedāvājumu");
    const openHtml = await renderHtml(open);
    expect(openHtml.html).toContain("match-ok");
    const fallback = await renderHtml(createElement(IrissOrderMatchFallback));
    expect(fallback.html).toContain("Atbilstības dati nav pieejami.");
  });
});
