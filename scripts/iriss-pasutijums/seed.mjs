/**
 * Izdomāti IRISS pasūtījumi ekrānu uzņēmumiem (nekādu īstu klientu, auto, tālruņu vai VIN).
 * Darbojas tikai pret vietējo serveri (serve.mjs).
 */
export const id = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
export const ORDER = { pilns: id(1), dalejs: id(2), tukss: id(3), garais: id(4), rezervets: id(5), neaktivs: id(6), miskaste: id(7) };

/** Blīvajam sarakstam (saraksts.mjs): 12 parasti pasūtījumi dažādos posmos. */
const M = (n, first, last, brandModel, totalBudget, over = {}) => ({
  id: id(n), clientFirstName: first, clientLastName: last, phone: `+371200001${String(n).padStart(2, "0")}`, email: `klients${n}@example.test`, orderDate: `2026-12-${String(24 - (n - 10)).padStart(2, "0")}`,
  brandModel, totalBudget, productionYears: "2018-2021", maxMileage: "150000", engineType: "Dīzelis", transmission: "Automāts", bodyType: "Universālis", listStatus: "active", ...over,
});
export const LIST_ORDERS = [
  M(10, "Anna", "Paraudziņa", "Audi A6 Avant", "28000", { equipmentRequired: "Āķis", listingLinkAuto1: ["https://example.test/a6"] }),
  M(11, "Mārtiņš", "Izdomāts", "BMW X3", "25000", { bodyType: "Apvidus", driveType: "4x4", listingLinkMobile: ["https://example.test/x3"] }),
  M(12, "SIA Paraugauto", "", "VW Passat Variant", "17500", { listStatus: "offered" }),
  M(13, "Ilze", "Piemēra", "Volvo V60", "19000-23000", {}),
  M(14, "Kārlis", "Testeris", "Škoda Octavia Combi", "15000", { searchOverride: "off" }),
  M(15, "Laura", "Demo", "Toyota RAV4 Hybrid", "30000", { engineType: "Hibrīds", bodyType: "Apvidus", listStatus: "reserved", advance: { amount: "500", paidAt: "2026-12-11", method: "transfer", invoiceNo: "PAR-0002" } }),
  M(16, "Edgars", "Paraugkalns", "Mercedes-Benz E 220 d", "32000", { bodyType: "Sedans" }),
  M(17, "Santa", "Izdomiņa", "Peugeot 5008", "18500", { bodyType: "Minivens", seatCount: "7" }),
  M(18, "Rihards", "Parauglejs", "Ford Transit Custom", "21000", { bodyType: "Mikroautobuss" }),
  M(19, "Zane", "Testa", "Kia Sportage", "20000", { bodyType: "Apvidus" }),
  M(20, "Andris", "Paraugs", "Opel Insignia", "12000", { listStatus: "completed" }),
  M(21, "Dace", "Neesoša", "Hyundai Tucson", "22000", { bodyType: "Apvidus" }),
];

const LONG = "Ļoti garš izdomāts teksts bez pārtraukuma par to, ko klients vēlas, ";
const AT = "2026-06-09T09:00:00.000Z";

export const ORDERS = [
  {
    id: ORDER.pilns, clientFirstName: "Jānis", clientLastName: "Paraugs", phone: "+37120000000", email: "janis@example.test", orderDate: "2026-06-09",
    brandModel: "VW Sharan", modelExtension: "Highline", productionYears: "2011-2012", totalBudget: "9000", maxMileage: "150000-300000", powerKw: "103-135",
    engineType: "Dīzelis", transmission: "Automāts", bodyType: "Minivens", seatCount: "", preferredColors: "Melna, pelēka", nonPreferredColors: "Zila, balta",
    damageTolerance: "Bez bojājumiem", sellerType: "dealer", budgetIncludes: "", equipmentRequired: "7 sēdvietas", equipmentDesired: "Āķis, Panorāmas jumts",
    notes: "Kontakti WhatsApp.", agentNotes: "Zvanīt pēc 17.", advance: { amount: "200", paidAt: "2026-06-09", method: "cash", invoiceNo: "" },
    listingLinkMobile: ["https://suchen.mobile.de/fahrzeuge/search.html?paraugs=1"], listStatus: "active", clientFinancingPercent: 20, dealClientFinancing20: true,
    communicationEvents: [{ id: "ev1", at: AT, kind: "whatsapp", title: "Nosūtīts WhatsApp", status: "sent", body: "Izdomāta ziņa" }],
    offers: [{ id: "of1", title: "Piedāvājums 1", brandModel: "VW Sharan 2.0 TDI", carPrice: "6500", deliveryPrice: "700", commissionFee: "1190", attachments: [], createdAt: AT, updatedAt: AT, validUntil: "2026-12-31" }],
  },
  { id: ORDER.dalejs, clientFirstName: "Anna", clientLastName: "Piemēra", phone: "", orderDate: "2026-12-20", brandModel: "Volvo XC60", totalBudget: "25000", engineType: "Dīzelis", listStatus: "active" },
  { id: ORDER.tukss, notes: ".", listStatus: "active" },
  {
    id: ORDER.garais, clientFirstName: "Aleksandrs-Maksimiliāns", clientLastName: "Garuzvārdiņš-Paraugbērziņš", phone: "+37120000001", email: "loti.gara.adrese.parbaudei.bez.partraukuma@example.test",
    orderDate: "2026-11-30", brandModel: "Mercedes-Benz Sprinter 319 CDI Tourer Extralang 4MATIC", modelExtension: "Exclusive Line ar visām papildu paketēm un piederumiem",
    productionYears: "2015-2022", totalBudget: "10000-125000", maxMileage: "1000-1250000", powerKw: "100-240", engineType: "Benzīns, Dīzelis, Hibrīds", transmission: "Manuāla, Automāts",
    bodyType: "Minivens, Mikroautobuss, Universālis, Apvidus", driveType: "4x4", seatCount: "7-9", budgetIncludes: "all", dealVat21Required: true,
    preferredColors: LONG.repeat(2), nonPreferredColors: LONG.repeat(2), damageTolerance: "Kosmētiski", maxRepairCostEur: "800", sellerType: "any",
    equipmentRequired: LONG.repeat(3), equipmentDesired: "Loti_gars_vards_bez_atstarpem_".repeat(5), notes: LONG.repeat(6), agentNotes: LONG.repeat(4),
    advance: { amount: "1500,50", paidAt: "2026-12-01", method: "transfer", invoiceNo: "PARAUGS-2026-000000000123456789" }, listStatus: "offered",
  },
  { id: ORDER.rezervets, clientFirstName: "Ilze", clientLastName: "Demo", phone: "+37120000002", orderDate: "2026-10-01", brandModel: "Škoda Superb", productionYears: "2019-2021", totalBudget: "18000", listStatus: "reserved" },
  { id: ORDER.neaktivs, clientFirstName: "Pēteris", clientLastName: "Izdomāts", phone: "+37120000003", orderDate: "2026-03-01", brandModel: "BMW 520d", listStatus: "inactive", inactiveReason: "Klients pārdomāja" },
  { id: ORDER.miskaste, clientFirstName: "Dzēsts", clientLastName: "Paraugs", phone: "+37120000004", orderDate: "2026-03-01", brandModel: "Audi A6", listStatus: "active" },
];

const car = (n, over = {}) => ({
  id: `parauga-auto-${n}`, platform: n % 2 ? "auto1" : "openline", externalId: `P${n}`, detailUrl: `https://example.test/auto/${n}`, orderIds: [ORDER.pilns], orderBrandModels: ["VW Sharan"],
  title: `VW Sharan 2.0 TDI paraugs ${n}`, manufacturer: "Volkswagen", year: n % 2 ? "2011" : "2012", firstRegistration: "2012-03", mileageKm: 160000 + n * 4100, fuel: "Dīzelis", transmission: "Automāts",
  powerKw: "103", location: "Paraugpilsēta", countryCode: "DE", imageUrl: "", currency: "EUR", priceStart: null, priceMinimal: null, priceCurrent: 5000 + n * 90, priceBuyNow: null, vatNote: "",
  auctionId: "", auctionStartAt: "", auctionEndAt: "", auctionStage: "", firstSeenAt: AT, lastSeenAt: AT, missingRuns: 0, change: n < 4 ? "new" : "unchanged", priceHistory: [], ...over,
});
/** Sludinājumi blīvajam sarakstam: beigu laiki rēķināti no palaišanas brīža, foto zīmē foto.mjs. */
const inH = (h) => new Date(Date.now() + h * 3_600_000).toISOString();
const lot = (n, orderNo, manufacturer, title, year, km, price, over = {}) => {
  const order = LIST_ORDERS.find((o) => o.id === id(orderNo));
  return car(n, {
    title, manufacturer, orderIds: [id(orderNo)], orderBrandModels: [order.brandModel], platform: ["auto1", "openline", "autobid", "ecarstrade", "mobilede"][n % 5],
    year: String(year), firstRegistration: `${year}-05`, mileageKm: km, priceCurrent: price, change: n % 3 ? "new" : "price_changed", powerKw: "140", bodyType: order.bodyType,
    imageUrl: `https://foto.example.test/${n}-1.jpg`, imageUrls: [1, 2, 3, 4].map((k) => `https://foto.example.test/${n}-${k}.jpg`), imageCount: 4,
    auctionStartAt: inH(-30), auctionEndAt: inH((n % 9) * 5 + 1.5), firstSeenAt: inH(-20), lastSeenAt: inH(-1), vin: `PARAUGS00000000${n}`,
    priceHistory: n % 3 ? [] : [{ at: inH(-20), field: "current", from: price + 600, to: price }], ...over,
  });
};
const LOTS = [
  lot(41, 10, "Audi", "Audi A6 Avant 40 TDI quattro", 2020, 98000, 24300), lot(42, 10, "Audi", "Audi A6 Avant 45 TDI S line", 2021, 121000, 27900), lot(43, 10, "Audi", "Audi A6 Avant 35 TDI", 2019, 134000, 19800),
  lot(44, 10, "Audi", "Audi A6 Avant 50 TDI quattro tiptronic", 2020, 143000, 26100), lot(45, 10, "Audi", "Audi A6 Avant 40 TDI Sport", 2018, 149000, 18700), lot(46, 10, "Audi", "Audi A6 Avant 40 TDI Design", 2019, 88000, 23400),
  lot(47, 10, "Audi", "Audi A6 Avant 45 TDI quattro", 2020, 112000, 25500), lot(48, 11, "BMW", "BMW X3 xDrive20d", 2019, 88000, 22400), lot(49, 11, "BMW", "BMW X3 xDrive30d M Sport", 2018, 131000, 23900),
  lot(50, 13, "Volvo", "Volvo V60 D4 Momentum", 2019, 110000, 17900, { powerKw: "145" }), lot(51, 13, "Volvo", "Volvo V60 B4 Inscription", 2020, 76000, 22600, { powerKw: "145" }), lot(52, 13, "Volvo", "Volvo V60 D3", 2019, 141000, 16200),
  lot(53, 16, "Mercedes-Benz", "Mercedes-Benz E 220 d Avantgarde", 2020, 104000, 27800), lot(54, 17, "Peugeot", "Peugeot 5008 1.5 BlueHDi Allure", 2019, 92000, 15400), lot(55, 19, "Kia", "Kia Sportage 1.6 CRDi", 2020, 83000, 17300),
  // Volvo ar 140 kW (52) IRISS nerāda nekur - izslēgšanas noteikums (lib/iriss-listings-exclude-rules.ts).
  // Pielaidē (km +8 000, gads 2017) un ārpus tās (vecs, liels nobraukums, benzīns).
  lot(56, 10, "Audi", "Audi A6 Avant 40 TDI Business", 2019, 158000, 19400), lot(57, 10, "Audi", "Audi A6 Avant 2.0 TDI ultra", 2017, 121000, 17100),
  lot(58, 10, "Audi", "Audi A6 Avant 3.0 TDI", 2014, 212000, 11200), lot(59, 10, "Audi", "Audi A6 Avant 45 TFSI", 2020, 64000, 25900, { fuel: "Benzīns" }), lot(60, 10, "Audi", "Audi A6 Avant 50 TDI", 2020, 241000, 18800),
  // «Kas traucē»: nobraukums (180-195 tūkst. km), degviela un gads ārpus pielaides; vecākais auto atrasts pirms 100 dienām.
  ...[180000, 184000, 188000, 191000, 193000, 195000].map((km, i) => lot(61 + i, 10, "Audi", `Audi A6 Avant 40 TDI Nr. K${i + 1}`, 2019, km, 17000 + i * 150, { firstSeenAt: inH(-24 * (100 - i * 9)) })),
  ...[0, 1, 2].map((i) => lot(67 + i, 10, "Audi", `Audi A6 Avant 45 TFSI Nr. B${i + 1}`, 2020, 70000 + i * 4000, 24000 + i * 300, { fuel: "Benzīns" })),
  ...[0, 1].map((i) => lot(70 + i, 10, "Audi", `Audi A6 Avant 40 TDI Nr. G${i + 1}`, 2016, 90000 + i * 5000, 17500 + i * 300)),
  ...[0, 1, 2, 3, 4].map((i) => lot(72 + i, 10, "Audi", `Audi A6 Avant 35 TDI Nr. T${i + 1}`, 2019 + (i % 2), 60000 + i * 12000, 21000 + i * 500)),
  // Noraidīti ar iemeslu (trīs «cena» -> ieteikums labot budžetu).
  ...[0, 1, 2, 3].map((i) => lot(80 + i, 10, "Audi", `Audi A6 Avant 50 TDI Nr. N${i + 1}`, 2020, 100000 + i * 3000, 27500 + i * 200)),
];
/** Noraidījumi ar iemeslu: lot 80-82 - cena, 83 - nobraukums. */
export const DISMISSED_WITH_REASON = [[80, "price"], [81, "price"], [82, "price"], [83, "km"]];
/** IRISS_DAUDZ=1: vēl 140 auto vienam pasūtījumam (ritināšana un ātrums garā sarakstā). */
const MANY = process.env.IRISS_DAUDZ ? Array.from({ length: 140 }, (_, i) => lot(200 + i, 10, "Audi", `Audi A6 Avant 40 TDI Nr. ${i + 1}`, 2016 + (i % 7), 70000 + i * 1100, 16000 + i * 70)) : [];
export const LISTINGS = {
  version: 2, generatedAt: AT, sources: [], vehicles: [...Array.from({ length: 25 }, (_, i) => car(i + 1)), ...LOTS, ...MANY],
  summary: { runId: "paraugs", startedAt: AT, finishedAt: AT, vehicleCount: 25, newCount: 3, changedCount: 0, goneCount: 0, okSources: 1, failedSources: 0, skippedSources: 0 },
};

export async function seed(ctx, base) {
  for (const record of [...ORDERS, ...LIST_ORDERS]) {
    const res = await ctx.request.post(`${base}/api/admin/iriss-pasutijumi`, { data: { record: { createdAt: AT, updatedAt: AT, workspaceRevision: 0, offers: [], ...record } } });
    if (!res.ok()) throw new Error(`seed ${record.brandModel}: ${res.status()} ${(await res.text()).slice(0, 200)}`);
  }
  // Jaunais PD no vecā piedāvājuma - rinda pasūtījuma «Piedāvājumi».
  const pd = await ctx.request.post(`${base}/api/admin/iriss-piedavajumi`, { data: { kind: "legacy", orderId: ORDER.pilns, offerId: "of1" } });
  if (!pd.ok()) console.log("PD nav izveidots:", pd.status(), (await pd.text()).slice(0, 200));
  const marked = await ctx.request.patch(`${base}/api/admin/iriss-listings/match-status`, { data: { items: LOTS.filter((v) => v.id !== "parauga-auto-52").map((v) => ({ orderId: v.orderIds[0], listingId: v.id, status: "jauns" })) } });
  if (!marked.ok()) console.log("Jaunie sludinājumi nav atzīmēti:", marked.status(), (await marked.text()).slice(0, 200));
  await ctx.request.delete(`${base}/api/admin/iriss-pasutijumi/${ORDER.miskaste}`);
  for (const [n, reason] of DISMISSED_WITH_REASON) {
    const veh = LOTS.find((v) => v.id === `parauga-auto-${n}`);
    const res = await ctx.request.patch(`${base}/api/admin/iriss-listings/dismiss`, { data: { items: [{ id: veh.id, platform: veh.platform, externalId: veh.externalId, hidden: true, orderId: id(10), reason }] } });
    if (!res.ok()) console.log("Noraidījums nav saglabāts:", res.status(), (await res.text()).slice(0, 200));
  }
  await seedRest(ctx, base);
}

const POST = async (ctx, url, data) => {
  const res = await ctx.request.post(url, { data });
  const json = await res.json().catch(() => ({}));
  if (!res.ok()) console.log("SEED", url.replace(/^https?:..[^/]+/, ""), res.status(), JSON.stringify(json).slice(0, 160));
  return json;
};
/** 2. kārta: Loģistika, Autoparks, Piedāvājumi - izdomāti auto un VIN (ar Z sākumā, tādu nav). */
const CARS = [
  ["Audi", "A6 Avant 40 TDI quattro", "2019", "Melna", "IRISS"], ["BMW", "X3 xDrive20d", "2020", "Zila", "DZA"], ["Volkswagen", "Passat Variant 2.0 TDI", "2018", "Pelēka", "IRISS"], ["Volvo", "V60 D4", "2019", "Balta", "IRISS"],
  ["Škoda", "Octavia Combi", "2020", "Sarkana", "DZA"], ["Toyota", "RAV4 Hybrid", "2021", "Sudraba", "IRISS"], ["Mercedes-Benz", "E 220 d T-Modell", "2018", "Melna", "DZA"], ["Peugeot", "5008 BlueHDi", "2019", "Zaļa", "IRISS"],
  ["Ford", "Transit Custom 2.0 L2H1", "2020", "Balta", "IRISS"], ["Kia", "Sportage", "2021", "Pelēka", "DZA"], ["Opel", "Insignia Sports Tourer", "2017", "Zila", "IRISS"], ["Hyundai", "Tucson", "2020", "Melna", "IRISS"],
];
const vinOf = (n) => `ZZZPARAUGS0${String(100000 + n * 7).slice(-6)}`;
const STAT = ["prep_waiting", "in_service", "for_sale", "reserved", "for_sale", "in_service"];
async function seedRest(ctx, base) {
  const L = `${base}/api/admin/iriss-logistics/orders`;
  const day = (n) => new Date(Date.UTC(2026, 11, 24 + n)).toISOString().slice(0, 10);
  const PLACE = [["Paraugstrasse 1, Bremen", 53.08, 8.8], ["Musterweg 5, Leipzig", 51.34, 12.37], ["Voorbeeldlaan 9, Utrecht", 52.09, 5.12]];
  for (let i = 0; i < 9; i += 1) {
    const [make, model] = CARS[i];
    const p = PLACE[i % 3];
    await POST(ctx, L, { make, model, title: `${make} ${model}`, vin: vinOf(50 + i), auction: ["auto1", "autobid", "openlane"][i % 3], priceEur: 9800 + i * 1350, mileageKm: 90000 + i * 9000, pickupAddress: p[0], pickupLat: p[1], pickupLng: p[2], geocodeStatus: "manual", pickupDate: i % 4 ? day(i - 1) : "", freeParkingUntil: i % 2 ? day(i - 2) : "", pickupRef: `PAR-${i}`, stockNo: `ST${i}`, toAutoparks: i < 2, nextAction: i === 3 ? "Gaidām dokumentus" : "" });
  }
  const A = `${base}/api/admin/iriss-autoparks-v2`;
  for (let i = 0; i < 24; i += 1) {
    const [make, model, year, color, owner] = CARS[i % CARS.length];
    const { id: carId } = await POST(ctx, `${A}/pamatdati`, { make, model, year, color, owner, vin: vinOf(i), status: "prep_waiting" });
    if (!carId) continue;
    if (i % STAT.length) await POST(ctx, `${A}/pamatdati/${carId}/statuss`, { status: STAT[i % STAT.length] });
    await ctx.request.patch(`${A}/iegade/${carId}`, { data: { purchaseDate: day(-3 * i - 2), vatMode: i % 2 ? "margin" : "gross" } });
  }
  const P = `${base}/api/admin/iriss-piedavajumi`;
  for (let i = 0; i < 14; i += 1) {
    const [make, model, year] = CARS[i % CARS.length];
    const o = LIST_ORDERS[i % LIST_ORDERS.length];
    const { id: pd } = await POST(ctx, P, { kind: i % 7 === 6 ? "request" : "manual", client: { name: `${o.clientFirstName} ${o.clientLastName}`.trim(), phone: o.phone, ...(i === 6 ? { orderId: o.id } : {}) } });
    if (!pd || i % 7 === 6) continue;
    const r = await ctx.request.patch(`${P}/${pd}`, { data: { vehicle: { title: `${make} ${model}`, vin: vinOf(i), firstRegistration: year }, price: String(14500 + i * 950), validUntil: day(i + 3) } });
    if (!r.ok()) console.log("SEED pd patch", r.status(), (await r.text()).slice(0, 160));
    const todo = [[], ["send"], ["send", "decline"], ["send"], ["send", "approve"], ["send", "approve"]][i % 7];
    for (const action of todo) await POST(ctx, `${P}/${pd}`, { action });
  }
}
