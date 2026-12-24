import { describe, expect, it } from "vitest";
import { AutoparksV2Filters, AutoparksV2List, AutoparksV2ListBody, AutoparksV2RowMenu } from "@/components/admin/iriss-autoparks-v2/AutoparksV2List";
import type { AutoparksV2ListRow } from "@/lib/iriss-autoparks-v2-list";
import { renderHtml, renderText } from "@/lib/test-render";
import { autoparksYearColor, cleanAutoparksColor } from "@/components/admin/iriss-autoparks-v2/ui";

const rows: AutoparksV2ListRow[] = [
  {
    id: "a",
    title: "Volkswagen Passat Variant",
    year: "2019",
    color: "Pelēka",
    vin: "WVWZZZ3CZKE012345",
    status: "in_service",
    owner: "IRISS",
    archived: false,
    hasPhoto: false,
    statusChangedAt: "2026-10-20",
    make: "Volkswagen",
    purchaseDate: "",
    purchasePriceEur: null, vatMode: "", clientOrder: false, inTrade: false,
  },
  {
    id: "b",
    title: "Audi A6 Avant",
    year: "2018",
    color: "Zila",
    vin: "WAUZZZ4G6JN445566",
    status: "for_sale",
    owner: "IRISS",
    archived: false,
    hasPhoto: false,
    statusChangedAt: "2026-10-21",
    make: "Audi",
    purchaseDate: "",
    purchasePriceEur: null, vatMode: "", clientOrder: false, inTrade: false,
  },
];

describe("Autoparks v2 saraksts (m01 plakans)", () => {
  it("viena rinda katram auto: nosaukums, statuss vārdos, VIN; darbības zem «···»", () => {
    const html = renderHtml(<AutoparksV2ListBody rows={rows} />);
    const text = renderText(<AutoparksV2ListBody rows={rows} />);
    expect(html.match(/data-photo-row=/g)).toHaveLength(2);
    for (const label of ["Volkswagen Passat Variant", "Audi A6 Avant", "WVWZZZ3CZKE012345", "Servisā", "Pārdošanā"]) expect(text, label).toContain(label);
    expect(html).toContain('aria-label="Darbības: Audi A6 Avant"');
    expect(html).not.toContain("<section");
  });

  it("telefonā trīs rindiņas: nosaukums, statuss, iegāde ar pilnu datumu pirms gada un krāsas; VIN zem «···»", () => {
    const html = renderHtml(<AutoparksV2ListBody rows={[{ ...rows[0]!, purchaseDate: "2026-12-07" }]} shown="date" />);
    const phone = html.match(/<span class="[^"]*phone[^"]*">(.*?)<\/span><\/span><\/span>/)?.[1] ?? "";
    expect(phone.replace(/<[^>]+>/g, "|").split("|").filter(Boolean)).toEqual(["Servisā", "Iegāde 07.12.2026 · 2019 · Pelēka"]);
  });

  it("«···» ir viss, kas agrāk bija kartītē un datora kolonnās", () => {
    const r = { ...rows[0]!, purchaseDate: "2026-10-20", vatMode: "margin" as const, clientOrder: true, inTrade: true, priceSheetState: "soon" as const };
    const html = renderHtml(<AutoparksV2RowMenu r={r} showVat showSum={false} onStatus={() => {}} />);
    const text = renderText(<AutoparksV2RowMenu r={r} showVat showSum={false} onStatus={() => {}} />);
    for (const label of ["Atvērt auto", "WVWZZZ3CZKE012345", "Kopēt", "2019 · Pelēka", "20.10.2026", "Margin", "Pasūtījums", "Drīzumā", "Tirdzniecībā", "Ceļā", "Pārdots"]) expect(text, label).toContain(label);
    expect(html.match(/data-ios-row="statuss-/g)).toHaveLength(6);
    const readOnly = renderHtml(<AutoparksV2RowMenu r={r} showVat={false} showSum={false} />);
    expect(readOnly).not.toContain("statuss-");
    expect(readOnly).not.toContain("Margin");
  });
});

const filters = (logisticsCount: number | null) => (
  <AutoparksV2Filters
    owners={[{ id: "all", label: "Visi", count: 2 }, { id: "DZA", label: "Dzintarzeme", count: 0 }, { id: "archive", label: "Arhīvs" }]}
    owner="all"
    onOwner={() => {}}
    inTradeOnly={false}
    inTradeCount={1}
    onInTrade={() => {}}
    sorts={["process", "make", "date_desc"]}
    sort="date_desc"
    onSort={() => {}}
    logisticsCount={logisticsCount}
    registryLabel="šodien 03:41"
  />
);

describe("Autoparks v2 saraksts bez Pamatdatu tiesības (j69)", () => {
  it("darbinieks tikai ar Servisu redz auto, bet ne pogu + Auto", () => {
    const text = renderText(<AutoparksV2List initialCars={rows} canAddCar={false} />);
    expect(text).toContain("Volkswagen Passat Variant");
    expect(renderHtml(<AutoparksV2List initialCars={rows} canAddCar={false} />)).not.toContain("Jauns auto");
  });

  it("ar Pamatdatiem poga «Jauns auto» paliek", () => {
    expect(renderHtml(<AutoparksV2List initialCars={rows} canAddCar />)).toContain('aria-label="Jauns auto"');
  });

  it("ar Loģistikas tiesību rāda pāreju uz Loģistiku ar aktīvo auto skaitu", () => {
    expect(renderHtml(filters(6))).toContain('href="/admin/iriss/logistika?view=map"');
    const text = renderText(filters(6));
    expect(text).toMatch(/Loģistika\s*6/);
    for (const label of ["Dzintarzeme", "Arhīvs", "Tikai tirdzniecībā (1)", "Marka A-Z", "šodien 03:41"]) expect(text, label).toContain(label);
  });

  it("bez Loģistikas tiesības pārejas nav", () => {
    expect(renderHtml(filters(null))).not.toContain("/admin/iriss/logistika");
  });
});

describe("Autoparks saraksts (Nils 27.10 makets)", () => {
  const withData = rows.map((r, i) => ({ ...r, vatMode: i === 0 ? ("margin" as const) : ("" as const), purchaseDate: i === 0 ? "2026-10-20" : "" }));

  it("kolonnas PVN un Iegāde; nav zināms - «-»", () => {
    const text = renderText(<AutoparksV2List initialCars={withData} showVat />);
    expect(text).toContain("Margin");
    expect(renderText(<AutoparksV2List initialCars={withData} />)).not.toContain("Margin");
    expect(text).toContain("20.10.2026");
  });

  it("ar Pamatdatu tiesību statusu maina sarakstā (izvēle ar visiem statusiem), bez tās - tikai žetons", () => {
    const html = renderHtml(<AutoparksV2List initialCars={withData} canChangeStatus />);
    expect(html).toContain("Mainīt statusu");
    expect(html).toContain("Noliktavā");
    expect(html).not.toContain("Pasūtījums");
    expect(renderHtml(<AutoparksV2List initialCars={withData} />)).not.toContain("Mainīt statusu");
  });

  it("katrs auto - sava kartīte ar saiti uz kabinetu", () => {
    const html = renderHtml(<AutoparksV2ListBody rows={withData} />);
    expect(html.match(/data-photo-row=/g)).toHaveLength(2);
    expect(html).toContain('href="/admin/iriss/autoparks-v2/a"');
  });
});

describe("Pasūtījums (Nils 27.10)", () => {
  it("atzīme rindā, nevis atsevišķs statuss", () => {
    const text = renderText(<AutoparksV2ListBody rows={[{ ...rows[0]!, clientOrder: true }]} />);
    expect(text).toContain("Pasūtījums");
    expect(renderText(<AutoparksV2ListBody rows={rows} />)).not.toContain("Pasūtījums");
  });
});

describe("Autoparka apakšvirsraksts (20.11: «2019 · Power:»)", () => {
  it("tukša etiķete krāsas vietā netiek rādīta", () => {
    expect(autoparksYearColor("2019", "Power:")).toBe("2019");
    expect(autoparksYearColor("2019", " Leistung : ")).toBe("2019");
    expect(cleanAutoparksColor("Power: 140 kW")).toBe("");
  });
  it("īsta krāsa paliek", () => {
    expect(autoparksYearColor("2019", "Sudraba metālisks")).toBe("2019 · Sudraba metālisks");
    expect(autoparksYearColor("", "Melna")).toBe("Melna");
    expect(autoparksYearColor("2020", "")).toBe("2020");
  });
});

describe("saraksta rinda ar «Power:» krāsas vietā", () => {
  it("nerāda tukšu etiķeti", () => {
    const text = renderText(<AutoparksV2ListBody rows={[{ ...rows[0]!, color: "Power:" }]} />);
    expect(text).not.toContain("Power:");
  });
});

describe("P2: «Ceļā bez Loģistikas» (Nils 20.11)", () => {
  const transit = (id: string, noLog: boolean): AutoparksV2ListRow => ({ ...rows[0]!, id, title: `Auto ${id}`, status: "in_transit", transitNoLogistics: noLog });

  it("brīdinājuma zīme tikai auto bez aktīva Loģistikas ieraksta", () => {
    const html = renderHtml(<AutoparksV2ListBody rows={[transit("x", true), transit("y", false)]} />);
    expect(html.match(/Ceļā bez Loģistikas/g)?.length).toBe(2); // telefona rindiņa + datora apakšrinda tikai rindai x
    const textOk = renderText(<AutoparksV2ListBody rows={[transit("y", false)]} />);
    expect(textOk).not.toContain("Ceļā bez Loģistikas");
  });

  it("«Ceļā» skaits neskaita auto bez Loģistikas; admina saite redzama tikai ar href", () => {
    const html = renderHtml(<AutoparksV2List initialCars={[transit("x", true), transit("y", false)]} transitFixHref="/admin/iriss/autoparks-v2/cela-bez-logistikas" />);
    expect(html).toContain("/admin/iriss/autoparks-v2/cela-bez-logistikas");
    expect(renderText(<AutoparksV2List initialCars={[transit("x", true), transit("y", false)]} />)).toMatch(/Ceļā\s*1/);
    const plain = renderHtml(<AutoparksV2List initialCars={[transit("x", true)]} />);
    expect(plain).not.toContain("cela-bez-logistikas");
  });
});
