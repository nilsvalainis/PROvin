/**
 * Izdomāti dati admina telefona skatu mērīšanai (nekādu īstu klientu, auto vai atslēgu).
 * Darbojas tikai pret e2e serveri (e2e/support/stack.mjs) ar viltoto Stripe.
 */
export const RICH_ID = "cs_test_ios_bagats";
export const EMPTY_ID = "cs_test_ios_tukss";
export const DEALER_ID = "cs_test_ios_dileris";
export const RICH_VIN = "WBAXX1100PARAG001";

const H = 3600;
/** [id, stundas atpakaļ, summa, rinda, VIN, auto, klients] */
const LIST = [
  [RICH_ID, 2, 9999, "premium", RICH_VIN, "BMW 520d", "Jānis Paraugs"],
  [EMPTY_ID, 5, 9999, "premium", "WVWZZZ3CZPE000002", "", "Anna Piemēra"],
  [DEALER_ID, 10, 3999, "dealer", "WAUZZZ4G0EN000003", "Audi A6 Avant quattro", "Kārlis Testiņš"],
  ["cs_test_ios_4", 20, 9999, "premium", "YV1DZ8256G2000004", "Volvo XC60 D4", "SIA Paraugauto"],
  ["cs_test_ios_5", 31, 9999, "premium", "TMBJJ7NP0K7000005", "Škoda Superb", "Ilze Demo"],
  ["cs_test_ios_6", 69, 9999, "premium", "WDD2130041A000006", "Mercedes-Benz E-klase", "Pēteris Izdomāts"],
  ["cs_test_ios_7", 37, 3999, "dealer", "JTMDJREV10D000007", "Toyota RAV4 Hybrid", "Jānis Paraugs"],
  ["cs_test_ios_8", 91, 9999, "premium", "WF0EXXWPCEH000008", "Ford Mondeo", "Anna Piemēra"],
];

const d = (y, m, day) => `${String(day).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
const mileageRows = (n, country = "Latvija") =>
  Array.from({ length: n }, (_, i) => {
    const months = i * 2;
    return { date: d(2026 - Math.floor(months / 12), 12 - (months % 12), 1 + (i % 27)), odometer: String(241300 - i * 3150), country };
  });
const P = "<p>Dati ir izdomāti. Nobraukums aug vienmērīgi, starp ierakstiem nav pretrunu. Bojājumi priekšpusē, remonts veikts.</p>";
const hex = (i) => i.toString(16).padStart(24, "0");
const photos = (prefix, n, off = 0) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${hex(off + i + 1)}` }));
const reg = (n) => ({
  mileage: mileageRows(n, "Zviedrija").map((r) => ({ ...r, origin: "Apskate" })),
  incidents: [{ date: "11.02.2022", amount: "1840", country: "Zviedrija", note: "Izdomāts ieraksts" }],
  timeline: mileageRows(4, "Zviedrija").map((r) => ({ ...r, event: "Tehniskā apskate" })),
  ownersSummary: "Divi īpašnieki",
  statusRecords: "",
  rawUnprocessedData: "",
  autoNotes: "",
  comments: P,
  aiContextRaw: "",
});
const vendor = (n) => ({
  serviceHistory: mileageRows(n, "Vācija"),
  incidents: [{ incidentNo: "1", csngDate: "11.02.2022", lossAmount: "1840 €" }],
  comments: P,
  aiContextRaw: "",
});

export function richWorkspace() {
  return {
    sourceBlocks: {
      csdd: {
        makeModel: "BMW 520d", registrationNumber: "ZZ-0000", firstRegistration: "2016-04-12", firstRegistrationLatvia: "2019-08-01",
        nextInspectionDate: "2027-01-14", prevInspectionDate: "2026-01-14", engineDisplacementCm3: "1995", enginePowerKw: "140",
        fuelType: "Dīzeļdegviela", emissionStandard: "EURO 6", ownerCountLatvia: "2", vin: RICH_VIN, modelYear: "2016", color: "Melna",
        registrationStatus: "Uzskaitē", previousRegistrationCountry: "Vācija", mileageHistory: mileageRows(60), comments: P,
      },
      ltab: { rows: [{ incidentNo: "1", csngDate: "11.02.2022", lossAmount: "1840 €" }], comments: P, aiContextRaw: "" },
      autodna: vendor(12), carvertical: vendor(12), carfax: vendor(6),
      auto_records: {
        serviceHistory: mileageRows(20, "Vācija"),
        serviceWorks: mileageRows(10, "Vācija").map((r) => ({ ...r, works: "Eļļas un filtru maiņa" })),
        comments: P, serviceHistoryNotes: P, oilChangeIntervalNotes: P,
      },
      cc_vin: { mileage: mileageRows(4, "Vācija"), comments: P, photoGroups: [{ id: "ih_phg_" + hex(1), title: "Izsole 2019", photos: photos("ih_ph_", 20) }] },
      asv: { mileage: mileageRows(3, "ASV"), comments: P },
      tjekbil: reg(5), carinfo: reg(6), traficom_fi: reg(3), mnt_ee: reg(4), lkf_ee: reg(1), finnik: reg(3),
      citi_avoti: { sections: [{ ...vendor(5), title: "Vietējais serviss" }] },
      tirgus: { listedForSale: "45", listingCreated: "01.11.2026", priceDrop: "500", comments: P },
      listing_analysis: { sellerPortrait: P, photoAnalysis: P, photoGroups: [{ id: "la_phg_" + hex(1), title: "Sludinājums", photos: photos("la_ph_", 20) }] },
    },
    iriss: P, apskatesPlāns: P, tehniskoRiskuAnalize: P, cenasAtbilstiba: "", previewConfirmed: false,
    incidentPhotoGroups: [{ id: "inc_phg_" + hex(1), title: "Bojājumi", photos: photos("inc_ph_", 20) }],
  };
}

export async function seed(ctx, base, fakeBase) {
  const now = Math.floor(Date.now() / 1000);
  for (const [id, h, cents, line, vin, , name] of LIST) {
    const r = await fetch(`${fakeBase}/__control/seed`, {
      method: "POST",
      body: JSON.stringify({
        id, created: now - h * H, amount_total: cents, customer_email: `klients-${id.slice(-2)}@example.test`,
        customer_details: { email: `klients-${id.slice(-2)}@example.test`, name, phone: "+37120000000" }, locale: "lv",
        metadata: { checkout_line: line, vin, listing_url: "https://example.test/sludinajums", report_delivery: "email" },
      }),
    });
    if (!r.ok) throw new Error(`seed ${id}`);
  }
  for (const [id, , , , , car] of LIST) {
    if (!car) continue;
    const workspace = id === RICH_ID ? richWorkspace() : { sourceBlocks: { csdd: { makeModel: car } } };
    const res = await ctx.request.patch(`${base}/api/admin/order-draft`, {
      headers: { origin: base },
      data: { sessionId: id, workspace, ...(id === RICH_ID ? { orderEdits: { mileageComment: P, internalComment: P } } : {}) },
    });
    if (!res.ok()) throw new Error(`draft ${id} ${res.status()} ${(await res.text()).slice(0, 200)}`);
  }
}
