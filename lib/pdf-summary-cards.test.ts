import { describe, expect, it } from "vitest";
import {
  emptyAutoRecordsBlock,
  emptyCsddFields,
  emptyTirgusFields,
  SOURCE_BLOCK_LABELS,
} from "@/lib/admin-source-blocks";
import { emptyCcVinBlock } from "@/lib/cc-vin-report";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { buildPdfReportSummaryTiles, buildPdfSummaryBannerTiles } from "@/lib/pdf-report-summary";
import {
  filterManualBannersForPdf,
  mergeProvinManualBanners,
  ownManualBanners,
  resolveProvinBanners,
  upsertProvinBannerOverride,
  computeCcVinAlertBanners,
  ccVinBannerKindFromLabel,
  computeProvinAlertBanners,
  computeProvinInfoBannersFromPayloadSlice,
  type ProvinManualBanner,
} from "@/lib/provin-alert-banners";

describe("kopsavilkuma kartītes", () => {
  it("manuālais ieraksts ar virsrakstu un vērtību kļūst par kartīti kā bāzes plāksnītes", () => {
    const tiles = buildPdfSummaryBannerTiles({
      manualBanners: [
        {
          id: "m1",
          title: "Servisa grāmatiņa",
          value: "Nav pieejama",
          text: "Pārdevējs uzrāda tikai pēdējo apkopi.",
          severity: "yellow",
        },
      ],
    });
    expect(tiles).toEqual([
      {
        id: "manual-m1",
        label: "Servisa grāmatiņa",
        value: "Nav pieejama",
        note: "Pārdevējs uzrāda tikai pēdējo apkopi.",
        tone: "warn",
        wide: false,
      },
    ]);
  });

  it("vecs ieraksts bez virsraksta: īss teksts kļūst par vērtību, garš - par platu kartīti", () => {
    const [short, long] = buildPdfSummaryBannerTiles({
      manualBanners: [
        { id: "s", text: "Atslēgas: 2 gab.", severity: "grey" },
        {
          id: "l",
          text: "Pārdevējs apstiprināja, ka automašīna pēdējos divus gadus stāvējusi neapsildītā garāžā un netika lietota ziemā.",
          severity: "red",
        },
      ],
    });
    expect(short).toMatchObject({ label: "Informācija", value: "Atslēgas: 2 gab.", note: "", tone: "neutral" });
    expect(long).toMatchObject({ label: "Svarīgi", value: "", tone: "alert", wide: true });
    expect(long!.note).toContain("neapsildītā garāžā");
  });

  it("odometra un negadījumu brīdinājumi neveido dublējošas kartītes", () => {
    const tiles = buildPdfSummaryBannerTiles({
      alertBanners: [
        { kind: "odometer", text: "…", severity: "red" },
        { kind: "incidents", text: "…", severity: "yellow" },
        { kind: "inspection", text: "…", severity: "yellow" },
      ],
    });
    expect(tiles.map((t) => t.id)).toEqual(["alert-inspection"]);
    expect(tiles[0]!.tone).toBe("warn");
  });

  it("informatīvā kartīte pārņem aprēķinātos laukus", () => {
    const tiles = buildPdfSummaryBannerTiles({
      infoBanners: [
        {
          kind: "lv_registration_tenure",
          text: "Saskaņā ar mūsu rīcībā esošajiem datiem…",
          label: "Reģistrācija Latvijā",
          value: "30 dienas",
          note: "Kopš 14.07.2026",
        },
      ],
    });
    expect(tiles[0]).toMatchObject({ label: "Reģistrācija Latvijā", value: "30 dienas", tone: "neutral" });
  });

  it("Reģistrācija Latvijā rāda dienu skaitu, tad Kopš datumu", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [{ date: "01.10.2023", odometer: "100000", country: "Latvija" }];
    const [banner] = computeProvinInfoBannersFromPayloadSlice(
      { csddForm: csdd },
      new Date("2023-10-31T12:00:00Z"),
    );
    expect(banner).toMatchObject({
      kind: "lv_registration_tenure",
      label: "Reģistrācija Latvijā",
      value: "30 dienas",
      note: "Kopš 01.10.2023",
    });
  });

  it("virsraksts un vērtība saglabājas pēc hidratācijas", () => {
    const merged = mergeProvinManualBanners([
      { id: "m1", title: " Riepas ", value: " 4 ziemas ", text: "Komplekts uz diskiem.", severity: "grey" },
    ]);
    expect(merged[0]).toMatchObject({ title: "Riepas", value: "4 ziemas" });
  });
});

describe("aprēķināto brīdinājumu labošana", () => {
  const inspection = { kind: "inspection", text: "Aprēķinātais teikums.", severity: "yellow" } as const;

  it("labojums pārraksta kartītes tekstu un krāsu, tukšie lauki paliek pēc noklusējuma", () => {
    const banners = upsertProvinBannerOverride([], "inspection", {
      severity: "red",
      value: "Beigusies 01.06.2026",
      text: "Apskate beigusies - pirms braukšanas jākārto atkārtoti.",
    });
    const tiles = buildPdfSummaryBannerTiles({ alertBanners: [inspection], manualBanners: banners });
    expect(tiles).toEqual([
      {
        id: "alert-inspection",
        label: "Tehniskā apskate",
        value: "Beigusies 01.06.2026",
        note: "Apskate beigusies - pirms braukšanas jākārto atkārtoti.",
        tone: "alert",
        wide: false,
      },
    ]);
  });

  it("labotais teksts maina arī admin joslu, bet noklusējumi paliek pieejami", () => {
    const banners = upsertProvinBannerOverride([], "inspection", { severity: "yellow", text: "Mans teksts." });
    const [resolved] = resolveProvinBanners({ alertBanners: [inspection], manualBanners: banners });
    expect(resolved).toMatchObject({ text: "Mans teksts.", severity: "yellow" });
    expect(resolved!.defaults.text).toBe("Aprēķinātais teikums.");
    expect(resolved!.defaults.card).toMatchObject({ label: "Tehniskā apskate" });
  });

  it("tukšs labojuma ieraksts nemaina ne tekstu, ne krāsu", () => {
    const banners = upsertProvinBannerOverride([], "inspection", { severity: "yellow" });
    const [resolved] = resolveProvinBanners({ alertBanners: [inspection], manualBanners: banners });
    expect(resolved).toMatchObject({ text: "Aprēķinātais teikums.", severity: "yellow", edited: false });
  });

  it("bez labojuma odometra brīdinājums kartīti neveido, ar aizpildītu vērtību - veido", () => {
    const banners = upsertProvinBannerOverride([], "odometer", {
      severity: "red",
      value: "2 pretrunas",
      text: "Divi rādījumi zemāki par iepriekšējiem.",
    });
    const withoutOverride = buildPdfSummaryBannerTiles({
      alertBanners: [{ kind: "odometer", text: "…", severity: "red" }],
    });
    const withOverride = buildPdfSummaryBannerTiles({
      alertBanners: [{ kind: "odometer", text: "…", severity: "red" }],
      manualBanners: banners,
    });
    expect(withoutOverride).toEqual([]);
    expect(withOverride).toEqual([
      {
        id: "alert-odometer",
        label: "Svarīgi",
        value: "2 pretrunas",
        note: "Divi rādījumi zemāki par iepriekšējiem.",
        tone: "alert",
        wide: false,
      },
    ]);
  });

  it("„atjaunot noklusējumu” dzēš labojumu, bet nesaskar manuālos ierakstus", () => {
    const manual: ProvinManualBanner = { id: "m1", text: "Atslēgas: 2 gab.", severity: "grey" };
    const withOverride = upsertProvinBannerOverride([manual], "inspection", { severity: "red", value: "X" });
    expect(withOverride).toHaveLength(2);
    const reset = upsertProvinBannerOverride(withOverride, "inspection", null);
    expect(reset).toEqual([manual]);
  });

  it("labojumi ceļo tajā pašā manualBanners sarakstā, bet nekļūst par manuālām kartītēm", () => {
    const merged = mergeProvinManualBanners([
      { id: "m1", text: "Atslēgas: 2 gab.", severity: "grey" },
      { id: "sagrozīts", kind: "inspection", value: "Beigusies", severity: "red" },
      { id: "dublikāts", kind: "inspection", value: "Otrais", severity: "yellow" },
      { id: "x", kind: "nezināms_veids", value: "Y", severity: "red" },
    ]);
    expect(merged.map((b) => b.id)).toEqual(["m1", "kind:inspection", "x"]);
    expect(ownManualBanners(merged).map((b) => b.id)).toEqual(["m1", "x"]);
    expect(filterManualBannersForPdf(merged).map((b) => b.id)).toEqual(["m1", "x"]);
  });

  it("starptautiskās vēstures labojums paliek override, nevis manuālais baneris", () => {
    const merged = mergeProvinManualBanners([
      {
        id: "kind:ccvin:fiksetie_bojajumi",
        kind: "ccvin:fiksetie_bojajumi",
        text: "Mans teksts",
        severity: "yellow",
      },
    ]);
    expect(ownManualBanners(merged)).toEqual([]);
    expect(merged[0]!.kind).toBe("ccvin:fiksetie_bojajumi");
  });

  it("starptautiskās vēstures brīdinājumi kļūst par kopsavilkuma kartītēm", () => {
    const banners = computeCcVinAlertBanners({
      ...emptyCcVinBlock(),
      checks: [
        { label: "Zādzību ieraksti", status: "Atrasts ieraksts", severity: "alert" },
        { label: "Fiksētie bojājumi", status: "2 bojājumi", severity: "alert" },
      ],
    });
    expect(banners).toHaveLength(1);
    expect(banners[0]!.kind).toBe(ccVinBannerKindFromLabel("Zādzību ieraksti"));
    expect(banners[0]!.text).toBe("Zādzību ieraksti: Atrasts ieraksts");

    const tiles = buildPdfSummaryBannerTiles({ alertBanners: banners });
    expect(tiles).toEqual([
      {
        id: "alert-ccvin-zadzibu_ieraksti",
        label: "Zādzību ieraksti",
        value: "Atrasts ieraksts",
        note: "Starptautiskajos vēstures reģistros fiksēta atzīme.",
        tone: "alert",
        wide: false,
      },
    ]);
  });

  it("Izsoļu portālu arhīva bojājumus apvieno ar vienoto negadījumu baneri, nevis dublē atsevišķi", () => {
    const banners = computeProvinAlertBanners({
      unifiedMileageRows: [],
      csddForm: emptyCsddFields(),
      manualLtabBlock: {
        rows: [{ csngDate: "01.06.2016", lossAmount: "1 500 €", incidentNo: "Latvija" }],
        comments: "",
      },
      manualVendorBlocks: [],
      ccVinBlock: {
        ...emptyCcVinBlock(),
        checks: [{ label: "Fiksētie bojājumi", status: "1 bojājums", severity: "alert" }],
        damages: [{ date: "01.06.2016", region: "Vācija", amount: "1 360 USD", description: "Negadījums" }],
      },
    });
    expect(banners.filter((b) => b.kind === "incidents")).toHaveLength(1);
    expect(banners.some((b) => b.kind === "ccvin:fiksetie_bojajumi")).toBe(false);
  });

  it("adds a yellow vignette banner for N1 cargo over 3000 kg", () => {
    const csdd = emptyCsddFields();
    csdd.vehicleType = "Kravas transporta furgons (N1)";
    csdd.grossMassKg = "3200";
    csdd.seatCount = "8";
    const banners = computeProvinAlertBanners({
      unifiedMileageRows: [],
      csddForm: csdd,
      manualLtabBlock: null,
      manualVendorBlocks: [],
    });
    const v = banners.find((b) => b.kind === "vignette");
    expect(v?.severity).toBe("yellow");
    expect(v?.text).toBe(
      "Pārvietojoties pa Latvijas galvenajiem autoceļiem, var būt nepieciešama vinjete.",
    );
    const tiles = buildPdfSummaryBannerTiles({ alertBanners: banners });
    expect(tiles.find((t) => t.id === "alert-vignette")).toEqual({
      id: "alert-vignette",
      label: "Vinjete",
      value: "Pilna masa virs 3000 kg",
      note: "Pārvietojoties pa Latvijas galvenajiem autoceļiem, var būt nepieciešama vinjete.",
      tone: "warn",
      wide: false,
    });
  });
});

describe("kopsavilkuma bāzes plāksnītes", () => {
  it("Captur: NOBRAUKUMS takes AutoDNA 49 136, not older CSDD or ss.lv", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [{ date: "11.10.2025", odometer: "41568", country: "Latvija" }];
    const tiles = buildPdfReportSummaryTiles({
      csddForm: csdd,
      autoRecordsBlock: emptyAutoRecordsBlock(),
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.autodna,
          mileageRows: [{ date: "01.07.2026", odometer: "49136", country: "Latvija" }],
          incidentRows: [],
          comments: "",
        },
        {
          title: SOURCE_BLOCK_LABELS.carvertical,
          mileageRows: [{ date: "01.07.2026", odometer: "49096", country: "Latvija" }],
          incidentRows: [],
          comments: "",
        },
      ],
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "01.08.2026",
        listingMileageDate: "01.08.2026",
        listingMileageOdometer: "50936",
        listingMileageCountry: "Latvija",
      },
      listingUrl: "https://www.ss.lv/msg/lv/transport/cars/renault/captur/x.html",
    });
    const mileage = tiles.find((t) => t.id === "mileage");
    expect(mileage?.value).toBe("49 136 km");
  });

  it("ļauj slēpt un pārrakstīt īpašnieku kartīti", () => {
    const input = {
      csddForm: emptyCsddFields(),
      autoRecordsBlock: null,
      ccVinBlock: emptyCcVinBlock(),
      manualVendorBlocks: [],
      citiAvoti: null,
    };
    const all = buildPdfReportSummaryTiles(input);
    expect(all.map((t) => t.id)).toEqual(["incidents", "listing"]);
    const hidden = buildPdfReportSummaryTiles(input, {
      pdfBannerInclude: { "summary:owners": false },
    });
    expect(hidden.map((t) => t.id)).toEqual(["incidents", "listing"]);
    const edited = buildPdfReportSummaryTiles(input, {
      manualBanners: [
        {
          id: "kind:summary:owners",
          kind: "summary:owners",
          title: "Īpašnieku skaits",
          value: "4 maiņas",
          text: "CarVertical: četras īpašnieku maiņas.",
          severity: "yellow",
        },
      ],
    });
    const owners = edited.find((t) => t.id === "owners");
    expect(owners?.value).toBe("4 maiņas");
    expect(owners?.note).toBe("CarVertical: četras īpašnieku maiņas.");
    expect(owners?.tone).toBe("warn");
  });
});

describe("sludinājuma vēstures kartīte", () => {
  it("rāda publicēšanas datumu, ilgumu un cenas izmaiņu no tirgus laukiem", () => {
    const tiles = buildPdfReportSummaryTiles({
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "01.08.2026",
        listedForSale: "47",
        priceDrop: "€ -500",
      },
    });
    expect(tiles.find((t) => t.id === "listing")).toEqual({
      id: "listing",
      label: "Sludinājuma vēsture",
      value: "47 dienas",
      note: "Publicēts: 01.08.2026 · Cenas izmaiņa: -500 €",
      tone: "neutral",
    });
  });

  it("cenas izmaiņu ņem no vēstures rindām, ja priceDrop ir tukšs, un sakārto pēc datuma", () => {
    const tiles = buildPdfReportSummaryTiles({
      tirgusForm: {
        ...emptyTirgusFields(),
        listedForSale: "22",
        priceHistory: [
          { date: "22.03.2026", price: 7999, mileage: 300000, year: 2012, delta: 0 },
          { date: "13.04.2026", price: 7850, mileage: 300000, year: 2012, delta: -149 },
        ],
      },
    });
    const listing = tiles.find((t) => t.id === "listing");
    expect(listing?.value).toBe("22 dienas");
    expect(listing?.note).toBe("Publicēts: 22.03.2026 · Cenas izmaiņa: -149 €");
    expect(listing?.tone).toBe("neutral");
  });

  it("saglabātais priceDrop ir svarīgāks par vēstures rindu starpību", () => {
    const tiles = buildPdfReportSummaryTiles({
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "01.08.2026",
        listedForSale: "10",
        priceDrop: "€ -500",
        priceHistory: [
          { date: "01.08.2026", price: 9000, mileage: null, year: null, delta: 0 },
          { date: "05.08.2026", price: 8000, mileage: null, year: null, delta: -1000 },
        ],
      },
    });
    expect(tiles.find((t) => t.id === "listing")?.note).toContain("-500 €");
    expect(tiles.find((t) => t.id === "listing")?.note).not.toContain("1 000");
  });

  it("virs 200 dienām kartīte ir sarkana, zem sliekšņa paliek pelēka", () => {
    const long = buildPdfReportSummaryTiles({
      tirgusForm: { ...emptyTirgusFields(), listedForSale: "201", listingCreated: "01.01.2026" },
    });
    expect(long.find((t) => t.id === "listing")).toMatchObject({
      value: "201 diena",
      tone: "alert",
    });
    const atLimit = buildPdfReportSummaryTiles({
      tirgusForm: { ...emptyTirgusFields(), listedForSale: "200" },
    });
    expect(atLimit.find((t) => t.id === "listing")?.tone).toBe("neutral");
  });

  it("bez sludinājuma datiem rāda Nav datu un nepaliek zaļa", () => {
    const tiles = buildPdfReportSummaryTiles({
      tirgusForm: emptyTirgusFields(),
      listingUrl: "https://www.ss.lv/msg/lv/transport/cars/audi/a3/x.html",
    });
    const listing = tiles.find((t) => t.id === "listing");
    expect(listing).toEqual({
      id: "listing",
      label: "Sludinājuma vēsture",
      value: "Nav datu",
      note: "",
      tone: "neutral",
    });
    expect(listing?.tone).not.toBe("ok");
  });

  it("trūkstošo datumu un cenu nenoklusē, ja zināms tikai ilgums", () => {
    const listing = buildPdfReportSummaryTiles({
      tirgusForm: { ...emptyTirgusFields(), listedForSale: "12" },
    }).find((t) => t.id === "listing");
    expect(listing?.value).toBe("12 dienas");
    expect(listing?.note).toBe("Publicēts: Nav datu · Cenas izmaiņa: Nav datu");
    expect(listing?.tone).toBe("neutral");
  });

  it("ļauj slēpt sludinājuma kartīti", () => {
    const tiles = buildPdfReportSummaryTiles(
      { tirgusForm: { ...emptyTirgusFields(), listedForSale: "12", listingCreated: "01.08.2026" } },
      { pdfBannerInclude: { "summary:listing": false } },
    );
    expect(tiles.map((t) => t.id)).not.toContain("listing");
  });

  it("ieliek kartīti 1. lapas «Galvenā informācija» režģī", () => {
    const html = buildClientReportDocumentHtml({
      payload: {
        sessionId: "cs_test",
        vin: "WAUZZZ8V5H1090010",
        created: Date.now(),
        amountTotal: 7999,
        currency: "eur",
        paymentStatus: "paid",
        listingUrl: null,
        customerEmail: null,
        customerPhone: null,
        customerName: null,
        contactMethod: null,
        notes: null,
        csdd: "",
        ltab: "",
        tirgus: "",
        citi: "",
        iriss: "",
        apskatesPlāns: "",
        tehniskoRiskuAnalize: "",
        cenasAtbilstiba: "",
        tirgusForm: {
          ...emptyTirgusFields(),
          listingCreated: "01.08.2026",
          listedForSale: "47",
          priceDrop: "€ -500",
        },
      } as ClientReportPayload,
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    // 1. lapas augšdaļa (makets 6a): sludinājuma kartīte tajā pašā kartīšu režģī, bez riska krāsas.
    const srcAt = html.indexOf('class="pdf-top6__src"');
    const grid = html.slice(html.indexOf('class="pdf-top6__grid"'), srcAt > 0 ? srcAt : undefined);
    const card = grid.slice(grid.indexOf("pdf-top6-card--listing"));
    expect(card).toContain("Sludinājuma vēsture");
    expect(card).toContain("47 dienas");
    expect(card).toContain("Publicēts: 01.08.2026");
    // 18.12 (Nils): kartītē viena īsa apakšrinda - cenas izmaiņa paliek sludinājuma sadaļā.
    expect(card.slice(0, card.indexOf("</div>"))).not.toContain("Cenas izmaiņa");
    expect(card.slice(0, card.indexOf("Publicēts"))).not.toContain("s-alert");
  });
});

describe("tirgus „Cenas izmaiņas (eiro)” rinda PDF", () => {
  function tirgusHtml(priceDrop: string): string {
    return buildClientReportDocumentHtml({
      payload: {
        sessionId: "cs_test",
        vin: "WAUZZZ8V5H1090010",
        created: Date.now(),
        amountTotal: 7999,
        currency: "eur",
        paymentStatus: "paid",
        listingUrl: null,
        customerEmail: null,
        customerPhone: null,
        customerName: null,
        contactMethod: null,
        notes: null,
        csdd: "",
        ltab: "",
        tirgus: "",
        citi: "",
        iriss: "",
        apskatesPlāns: "",
        tehniskoRiskuAnalize: "",
        cenasAtbilstiba: "",
        tirgusForm: { ...emptyTirgusFields(), listedForSale: "47", priceDrop },
      } as ClientReportPayload,
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
  }

  function priceDropCell(html: string): string {
    const i = html.indexOf("Cenas izmaiņas (eiro):");
    expect(i).toBeGreaterThan(-1);
    return html.slice(i, html.indexOf("</tr>", i));
  }

  it("kritums: vecais „€ -500” rādās „-500 €” ar bultiņu uz leju", () => {
    const cell = priceDropCell(tirgusHtml("€ -500"));
    expect(cell).toContain("-500 €");
    expect(cell).not.toContain("€ -500");
    expect(cell).toContain("pdf-price-drop-arrow");
  });

  it("pieaugums „+2 000 €” netiek rādīts ar krituma bultiņu", () => {
    const cell = priceDropCell(tirgusHtml("€ +2000"));
    expect(cell).toContain("+2 000 €");
    expect(cell).not.toContain("pdf-price-drop-arrow");
  });
});
