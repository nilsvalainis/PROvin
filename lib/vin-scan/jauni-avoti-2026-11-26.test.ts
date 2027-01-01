import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const scanFetch = vi.fn();
vi.mock("@/lib/vin-scan/http", () => ({
  scanFetch: (...args: unknown[]) => scanFetch(...args),
}));

import {
  isVinScanSourceId,
  vinScanSourceCategory,
  vinScanSourceLinkOnly,
} from "@/lib/vin-scan/catalog";
import { isVinScanHealthFailure } from "@/lib/vin-scan/source-health-outcomes";
import { czPoliceSearchUrl, parseCzPoliceDetail, parseCzPoliceHits, parseCzPoliceSearch } from "@/lib/vin-scan/cz-police";
import { freeVinScanSourceIds, isPaidVinScanSourceId } from "@/lib/vin-scan/free-sources";
import { vinScanManualLinks } from "@/lib/vin-scan/manual-links";
import { emptyVinScanPlates } from "@/lib/vin-scan/plates";
import { probeCzPolice, probeLinkOnly } from "@/lib/vin-scan/probes-new-sources";
import { buildVinScanFacts } from "@/lib/vin-scan/summary";
import { vinScanSourceNeedsRescan } from "@/lib/vin-scan/health";
import { vinScanV4Kind, vinScanV4Notice } from "@/lib/vin-scan/v4-view";
import { isVinScanWantedSource, vinScanWantedStatusLabel } from "@/lib/vin-scan/wanted";

const fx = (dir: string, name: string) => readFileSync(join(__dirname, "__fixtures__", dir, name), "utf8");

const CZ_VIN = "TMBJJ7NE9L0123456"; // izdomāts, sakrīt ar sintētisko fiktūru
const NONE_VIN = "WVWZZZ1KZ6W000001"; // reālā 26.11 testa vaicājuma VIN (nav meklēšanā)
const US_ACURA = "5J8TB2H53CA000001";
const EU_BMW = "WBA5R1C0XLFH42873";

function ctx(vin: string) {
  return { vin, plates: emptyVinScanPlates(), listingUrl: "" };
}

afterEach(() => {
  scanFetch.mockReset();
});

describe("CZ policija (Pátrání po vozidlech)", () => {
  it("katalogā: zādzība, automātisks, bezmaksas, «Meklēšanā» kartīte", () => {
    expect(isVinScanSourceId("cz_patrani")).toBe(true);
    expect(vinScanSourceCategory("cz_patrani")).toBe("zadziba");
    expect(vinScanSourceLinkOnly("cz_patrani")).toBe(false);
    expect(isPaidVinScanSourceId("cz_patrani")).toBe(false);
    expect(freeVinScanSourceIds()).toContain("cz_patrani");
    expect(isVinScanWantedSource("cz_patrani")).toBe(true);
    expect(czPoliceSearchUrl(" tmbjj7ne9l0123456 ")).toBe(`https://policie.gov.cz/patrani-vozidla?Vin=${CZ_VIN}`);
  });

  it("reāla «Nebyly nalezeny žádné výsledky» lapa ir none; VIN tikai formas laukā nav trāpījums", () => {
    const html = fx("cz-policie", "nav-meklesana.html");
    expect(html).toContain(`value="${NONE_VIN}"`);
    expect(parseCzPoliceHits(html, NONE_VIN)).toEqual([]);
    expect(parseCzPoliceSearch(200, html, NONE_VIN)).toMatchObject({ status: "none", summary: "Nav meklēšanā" });
    expect(vinScanWantedStatusLabel("none")).toBe("Nav meklēšanā");
  });

  it("tabulas rinda ar šo VIN ir found ar marku, RZ un detaļām", () => {
    const html = fx("cz-policie", "meklesana-trapijums.html");
    const hits = parseCzPoliceHits(html, CZ_VIN);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ druh: "osobní automobil", vyrobce: "ŠKODA", typ: "OCTAVIA", rz: "5AB 1234", mpz: "CZ" });
    expect(hits[0]?.detailUrl).toBe(`https://policie.gov.cz/patrani-vozidla?id=987654&Vin=${CZ_VIN}`);
    const detail = parseCzPoliceDetail(fx("cz-policie", "detail.html"));
    expect(detail).toEqual({ barva: "šedá", rokVyroby: "2020", datumVyhlaseni: "14.03.2026" });
    const parsed = parseCzPoliceSearch(200, html, CZ_VIN, detail);
    expect(parsed.status).toBe("found");
    expect(parsed.summary).toBe("Meklēšanā (Čehijas policija). ŠKODA OCTAVIA, RZ 5AB 1234 (CZ), šedá, 2020. g., meklēšanā kopš 14.03.2026");
    expect(parsed.flags).toMatchObject({ wanted: true, stolen: true });
  });

  it("cita VIN rinda nav trāpījums; nezināma lapa un HTTP kļūda ir unknown, nevis «nav meklēšanā»", () => {
    const html = fx("cz-policie", "meklesana-trapijums.html");
    expect(parseCzPoliceSearch(200, html, "TMBJJ7NE9L0999999").status).toBe("unknown");
    expect(parseCzPoliceSearch(200, "<html><body>Údržba systému</body></html>", CZ_VIN).status).toBe("unknown");
    expect(parseCzPoliceSearch(503, "", CZ_VIN).status).toBe("unknown");
  });

  it("503 (17. un 18.12): «avots neatbild», nekur nav «nav meklēšanā» / «nav atrasts», skenēs vēlreiz", async () => {
    // Arī tad, ja kļūdas lapā nejauši ir «nav rezultātu» teksts.
    for (const text of ["", fx("cz-policie", "nav-meklesana.html")]) {
      scanFetch.mockReset().mockResolvedValueOnce({ status: 503, text });
      const row = await probeCzPolice(ctx(CZ_VIN));
      expect(scanFetch).toHaveBeenCalledTimes(1);
      expect(row).toMatchObject({ status: "unknown", summary: "CZ policija: avots neatbild (HTTP 503), nav pārbaudīts" });
      expect(vinScanWantedStatusLabel(row.status)).not.toMatch(/Nav meklēšanā/);
      expect(vinScanV4Kind(row)).toBe("error");
      expect(JSON.stringify(vinScanV4Notice(row))).not.toMatch(/nav atrasts|nav ierakst/i);
      expect(vinScanSourceNeedsRescan(row.status, row.summary)).toBe(true);
      expect(buildVinScanFacts([row], CZ_VIN).wanted).toEqual([]);
    }
    expect(parseCzPoliceSearch(403, "", CZ_VIN).summary).toContain("piekļuve atteikta");
  });

  it("policijas lapa atslēgta pēc kiberuzbrukuma: skaidrs teksts, nav mūsu kļūda, nav «nav meklēšanā»", () => {
    const html = "<p>Z důvodu kybernetického útoku proběhlo dočasné odpojení systémů Policie ČR.</p>";
    const row = parseCzPoliceSearch(503, html, CZ_VIN);
    expect(row).toMatchObject({ status: "unknown", summary: "Čehijas policija savu lapu ir atslēgusi, nav pārbaudīts" });
    expect(isVinScanHealthFailure(row.status, row.summary)).toBe(false);
  });

  it("zonde: viens GET bez trāpījuma; ar trāpījumu vēl detaļu lapa", async () => {
    scanFetch.mockResolvedValueOnce({ status: 200, text: fx("cz-policie", "nav-meklesana.html") });
    const none = await probeCzPolice(ctx(NONE_VIN));
    expect(scanFetch).toHaveBeenCalledTimes(1);
    expect(scanFetch.mock.calls[0]?.[0]).toBe(czPoliceSearchUrl(NONE_VIN));
    expect(none).toMatchObject({ id: "cz_patrani", status: "none" });

    scanFetch.mockReset();
    scanFetch
      .mockResolvedValueOnce({ status: 200, text: fx("cz-policie", "meklesana-trapijums.html") })
      .mockResolvedValueOnce({ status: 200, text: fx("cz-policie", "detail.html") });
    const found = await probeCzPolice(ctx(CZ_VIN));
    expect(scanFetch).toHaveBeenCalledTimes(2);
    expect(found.status).toBe("found");
    expect(found.summary).toContain("meklēšanā kopš 14.03.2026");
    expect(buildVinScanFacts([found], CZ_VIN).wanted).toEqual(["CZ policija"]);
  });

  it("zonde: tīkla kļūda ir unknown ar saiti", async () => {
    scanFetch.mockRejectedValueOnce(new Error("timeout"));
    const row = await probeCzPolice(ctx(CZ_VIN));
    expect(row.status).toBe("timeout");
    expect(row.openUrl).toBe(czPoliceSearchUrl(CZ_VIN));
  });
});

describe("Kanāda: CPIC un IBC VIN Verify (tikai saites)", () => {
  it("noteikumi neatļauj automatizāciju -> saites, tikai Ziemeļamerikas VIN", () => {
    for (const id of ["ca_cpic", "ca_ibc"]) {
      expect(vinScanSourceLinkOnly(id), id).toBe(true);
      expect(freeVinScanSourceIds(), id).not.toContain(id);
    }
    expect(vinScanSourceCategory("ca_cpic")).toBe("zadziba");
    expect(vinScanSourceCategory("ca_ibc")).toBe("apdrosinasana");
    const us = vinScanManualLinks(US_ACURA);
    expect(us.find((l) => l.id === "ca_cpic")?.href).toBe(`https://www.cpic-cipc.ca/sve-rve-eng.htm?vin=${US_ACURA}`);
    expect(us.find((l) => l.id === "ca_ibc")?.href).toContain("ibc.ca");
    const eu = vinScanManualLinks(EU_BMW).map((l) => l.id);
    expect(eu).not.toContain("ca_cpic");
    expect(eu).not.toContain("ca_ibc");
  });

  it("saites zonde neko nelasa: browser_only ar saiti", () => {
    const row = probeLinkOnly("ca_cpic", ctx(US_ACURA));
    expect(row.status).toBe("browser_only");
    expect(row.openUrl).toContain("cpic-cipc.ca");
    expect(scanFetch).not.toHaveBeenCalled();
  });
});
