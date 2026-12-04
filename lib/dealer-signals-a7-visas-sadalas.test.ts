import { describe, expect, it } from "vitest";

import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { regenerateDealerSignalsFromData, type DealerSignalsState } from "@/lib/dealer-signals";
import { detectDealerSignalsFull, type DealerSignalsDetectInput } from "@/lib/dealer-signals-detect";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

/**
 * Nils 04.12 (A7): «Signālu sadaļa neredz brīdinājumus un sarkanos karogus visās ielasītajās sadaļās».
 * Viena fikstūra katram avotam (anonimizētas formas no reāliem pasūtījumiem, izdomāti VIN / numuri).
 */
const VIN = "WAUZZZ4M0FD000000";

function blocks(patch: Record<string, unknown>): WorkspaceSourceBlocks {
  return mergeSourceBlocksWithDefaults(patch as unknown);
}

function ind(p: Partial<VinScanIndicator> & Pick<VinScanIndicator, "id">): VinScanIndicator {
  return { label: p.id, country: "", status: "found", summary: "", detail: "", openUrl: null, ...p } as VinScanIndicator;
}

function detect(input: Partial<DealerSignalsDetectInput>) {
  return detectDealerSignalsFull({ sourceBlocks: blocks({}), vin: VIN, ...input });
}

describe("A7: signāli no visām ielasītajām sadaļām", () => {
  it("tukšs pasūtījums - signālu nav", () => {
    expect(detect({}).kinds).toEqual([]);
  });

  it("LTAB: OCTA atlīdzības rindas (arī bez summas) -> negadījumi", () => {
    const sb = blocks({
      ltab: {
        rows: [
          { incidentNo: "Latvija", csngDate: "30.03.2025", lossAmount: "1 650,00 €" },
          { incidentNo: "Latvija", csngDate: "30.05.2016", lossAmount: "" },
        ],
      },
    });
    expect(detect({ sourceBlocks: sb }).kinds).toContain("incidents");
  });

  it("LTAB izziņa: negadījumu skaits / atlīdzības -> negadījumi; «0» - nē", () => {
    const yes = blocks({ ltab: { certificate: { accidentCount: "2", claims: [{ date: "30.03.2025", amount: "1650.00" }] } } });
    const no = blocks({ ltab: { certificate: { accidentCount: "0", claims: [] } } });
    expect(detect({ sourceBlocks: yes }).kinds).toContain("incidents");
    expect(detect({ sourceBlocks: no }).kinds).not.toContain("incidents");
  });

  it("CSDD «Būtiski bojājumi CSNg» ar datumu -> negadījumi", () => {
    const sb = blocks({
      csdd: { rawUnprocessedData: "Būtiski bojājumi CSNg\nInformācija no policijas: 12.03.2021 Sadursme\n" },
    });
    expect(detect({ sourceBlocks: sb }).kinds).toContain("incidents");
  });

  it("izsoļu arhīvs: sarkanais karogs «Negadījumi: 2 problēmas» bez izvilktām rindām -> negadījumi", () => {
    const sb = blocks({ cc_vin: { checks: [{ label: "Negadījumi", status: "2 problēmas", severity: "alert" }] } });
    expect(detect({ sourceBlocks: sb }).kinds).toContain("incidents");
    const ok = blocks({ cc_vin: { checks: [{ label: "Negadījumi", status: "Nav", severity: "ok" }] } });
    expect(detect({ sourceBlocks: ok }).kinds).not.toContain("incidents");
  });

  it("izsoļu arhīvs: apdrošinātāju / norakstīšanas ieraksts ar datumu -> negadījumi", () => {
    const sb = blocks({ cc_vin: { insurance: [{ date: "12.05.2021", label: "Copart Inc.", detail: "Statuss: Pārdots" }] } });
    expect(detect({ sourceBlocks: sb }).kinds).toContain("incidents");
  });

  it("izsoļu arhīvs: «Norakstīto auto izsoles» -> totālā bojāeja; «Ķīlas, aresta …» -> ķīla", () => {
    const loss = detect({
      sourceBlocks: blocks({ cc_vin: { checks: [{ label: "Norakstīto auto izsoles", status: "Atrastas problēmas", severity: "alert" }] } }),
    });
    expect(loss.kinds).toContain("special_status");
    expect(loss.statusVariant).toBe("total_loss");
    const lien = detect({
      sourceBlocks: blocks({
        cc_vin: { checks: [{ label: "Ķīlas, aresta un eksporta ieraksti", status: "Atrastas problēmas", severity: "alert" }] },
      }),
    });
    expect(lien.statusVariant).toBe("lien");
  });

  it("ASV atskaite: pārbaude «Salvage (norakstīts)» -> totālā bojāeja", () => {
    const r = detect({ sourceBlocks: blocks({ asv: { checks: [{ label: "Salvage (norakstīts)", status: "atrasts ieraksts", severity: "alert" }] } }) });
    expect(r.statusVariant).toBe("total_loss");
  });

  it("Dānijas reģistrs: līzinga periodi -> līzinga ieraksts", () => {
    const r = detect({ sourceBlocks: blocks({ tjekbil: { statusRecords: "Izmantošanas veids: Privāti\nLīzings: 29.01.2024 - 26.02.2026 (2 periodi)" } }) });
    expect(r.kinds).toContain("special_status");
    expect(r.statusVariant).toBe("leasing");
  });

  it("Somijas Traficom: izņemts no reģistra bojājumu dēļ -> īpašs statuss", () => {
    const r = detect({
      sourceBlocks: blocks({ traficom_fi: { statusRecords: "Restriction: Vehicle decommissioning (Deregistrated due to a damage)." } }),
    });
    expect(r.kinds).toContain("special_status");
  });

  it("parasts reģistra statuss («Satiksmē: nē», privāta izmantošana) - signāla nav", () => {
    const r = detect({ sourceBlocks: blocks({ carinfo: { statusRecords: "Satiksmē: nē\nKrāsa: melna" }, tjekbil: { statusRecords: "Izmantošanas veids: Privāti" } }) });
    expect(r.kinds).not.toContain("special_status");
  });

  it("VIN SCAN lkf.ee (Igaunijas OCTA) atradums, bloks nav ielasīts -> negadījumi; «nav atrasti» - nē", () => {
    expect(detect({ vinScan: { indicators: [ind({ id: "lkf_ee", summary: "Atrasti 2 OCTA atlīdzības gadījumi" })] } }).kinds).toContain(
      "incidents",
    );
    expect(
      detect({ vinScan: { indicators: [ind({ id: "lkf_ee", status: "none", summary: "OCTA atlīdzības gadījumi nav atrasti" })] } }).kinds,
    ).not.toContain("incidents");
  });

  it("VIN SCAN ārvalstu reģistrs ar datētu rādījumu / apskati -> citas valsts reģistrs; bez faktiem - nē", () => {
    const withKm = ind({ id: "carinfo", summary: "BMW 520d, 2020, 68 000 km", mileage: [{ date: "2024-01-24", odometer: "68 000", source: "car.info" }] });
    const withInsp = ind({ id: "esyn", summary: "2 apskates", inspections: [{ date: "2024-01-24", result: "izturēta" }] });
    const bare = ind({ id: "tjekbil", summary: "SAAB 9-3 X, 2011, Afmeldt" });
    expect(detect({ vinScan: { indicators: [withKm] } }).kinds).toContain("foreign_registry");
    expect(detect({ vinScan: { indicators: [withInsp] } }).kinds).toContain("foreign_registry");
    expect(detect({ vinScan: { indicators: [bare] } }).kinds).not.toContain("foreign_registry");
  });

  it("ārvalstu reģistra bloks ar nobraukuma rindu -> citas valsts reģistrs", () => {
    const sb = blocks({ mnt_ee: { mileage: [{ date: "25.09.2025", odometer: "150 000", country: "Igaunija", origin: "" }] } });
    expect(detect({ sourceBlocks: sb }).kinds).toContain("foreign_registry");
  });

  it("VIN SCAN DSB (Dānijas servisa vēsture, maksas) -> papildu vēstures ieraksti", () => {
    const dsb = ind({ id: "dsb", summary: "2 servisa ieraksti (BMW 520d xDrive). Pilns pārskats ir maksas" });
    expect(detect({ vinScan: { indicators: [dsb] } }).kinds).toContain("extra_history");
  });

  it("AutoDNA priekšskats: vēsture un arhīva foto -> papildu vēsture + arhīva foto (ar skaitu)", () => {
    const adna = ind({
      id: "autodna_precheck",
      summary: "AutoDNA priekšskatījums: 49 ieraksti · vēsture 9 · arhīva foto 14",
      detail:
        "Kopā: 49\nTransportlīdzekļa vēsture: ir · 9\nAuto arhīva fotogrāfijas: ir · 14\nAuto zādzības pārbaude: ir · 14/14",
    });
    const r = detect({ vinScan: { indicators: [adna] } });
    expect(r.kinds).toEqual(expect.arrayContaining(["extra_history", "archive_photos"]));
    expect(r.photos?.archive_photos).toBe(14);
  });

  it("AutoDNA priekšskats bez vēstures / foto («nav · 0») - signālu nav", () => {
    const adna = ind({
      id: "autodna_precheck",
      detail: "Kopā: 27\nTransportlīdzekļa vēsture: nav · 0\nAuto arhīva fotogrāfijas: nav · 0\nAuto zādzības pārbaude: ir · 14/14",
    });
    expect(detect({ vinScan: { indicators: [adna] } }).kinds).toEqual([]);
  });

  it("CARFAX.eu priekšskats ar ≥2 ierakstiem -> papildu vēsture; pārlūka bloķēts (reCAPTCHA) - nē", () => {
    expect(detect({ vinScan: { indicators: [ind({ id: "carfax_eu", summary: "3 ieraksti CARFAX priekšskatījumā (IT 3)" })] } }).kinds).toContain(
      "extra_history",
    );
    expect(
      detect({ vinScan: { indicators: [ind({ id: "carfax_eu", status: "browser_only" as VinScanIndicator["status"], summary: "reCAPTCHA" })] } })
        .kinds,
    ).toEqual([]);
  });

  it("AutoDNA paneļa priekšpārbaude (bez VIN SCAN) -> arhīva foto / vēsture", () => {
    const r = detect({ autodnaPrecheck: { photos: 33, history: 1 } });
    expect(r.kinds).toEqual(expect.arrayContaining(["archive_photos", "extra_history"]));
  });

  it("izsoles: VIN SCAN izsoļu foto -> izsoļu fotogrāfijas", () => {
    const bid = ind({ id: "bid_cars", country: "US", auctions: [{ date: "2022-11-04", photoCount: 10 }] as VinScanIndicator["auctions"] });
    expect(detect({ vinScan: { indicators: [bid] } }).kinds).toContain("auction_photos");
  });
});

describe("A5: «Pārģenerēt no datiem»", () => {
  const detected = { kinds: ["incidents", "extra_history"] as const };

  it("izslēgts «Nav PDF» + vecs saraksts -> slēdzis ieslēgts, atrastie tipi ar ķeksi, paziņojums", () => {
    const stored: DealerSignalsState = {
      enabled: false,
      items: [{ kind: "extra_history", checked: false, text: "Vecs teksts" }],
      known: ["extra_history"],
    };
    const r = regenerateDealerSignalsFromData(stored, { kinds: [...detected.kinds] });
    expect(r.state.enabled).toBe(true);
    expect(r.state.items.map((i) => [i.kind, i.checked, i.text])).toEqual([
      ["incidents", true, undefined],
      ["extra_history", true, undefined],
    ]);
    expect(r.notice).toBe("Pārģenerēts no datiem: 2 signāli PDF · +1 jauns");
  });

  it("nekas nav mainījies -> paziņojums, ka teksti atjaunoti (poga nav «mirusi»)", () => {
    const stored: DealerSignalsState = { enabled: true, items: [{ kind: "incidents", checked: true }, { kind: "extra_history", checked: true }] };
    expect(regenerateDealerSignalsFromData(stored, { kinds: [...detected.kinds] }).notice).toBe(
      "Pārģenerēts no datiem: 2 signāli PDF · teksti atjaunoti",
    );
  });

  it("datos signālu vairs nav -> saraksts tukšs, paziņojums; manuālais paliek", () => {
    const stored: DealerSignalsState = {
      enabled: true,
      items: [{ kind: "incidents", checked: true }, { kind: "us_history", checked: true, manual: true }],
    };
    const r = regenerateDealerSignalsFromData(stored, { kinds: [] });
    expect(r.state.items.map((i) => i.kind)).toEqual(["us_history"]);
    expect(r.notice).toBe("Pārģenerēts no datiem: 1 signāls PDF · 1 vairs nav datos");
    expect(regenerateDealerSignalsFromData({ enabled: false, items: [] }, { kinds: [] }).notice).toBe("Pārģenerēts: datos signālu nav");
  });
});
