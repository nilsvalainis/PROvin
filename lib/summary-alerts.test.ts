import { describe, expect, it } from "vitest";

import { buildSummaryAlerts, photoTextShowsRust, withoutSummaryAlerts } from "@/lib/summary-alerts";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { postprocessSummaryText } from "@/lib/summary-postprocess";

const row = (date: string, price: number) => ({ date, price, mileage: null, year: 2016, delta: 0 }) as never;
const now = new Date("2026-12-27T12:00:00Z");
const alerts = buildSummaryAlerts({
  registrationStatus: "Noņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz 05.04.2026",
  lastInspectionDate: "16.04.2025",
  priceHistory: [row("22.12.2026", 16400), row("27.04.2026", 21200)],
  photoPlain: "Redzamas arī rūsas pazīmes, kas ir tipiski šim vecumam.",
  now,
});

describe("kopsavilkuma brīdinājumi kodā (Multivan 27.12.2026)", () => {
  it("apskate, cena un rūsa", () => {
    expect(alerts.map((a) => a.sentence)).toEqual([
      "Pēdējā zināmā tehniskā apskate veikta 2025. gada aprīlī, un tās termiņš beidzies 2026. gada aprīlī, bet jaunas apskates datos nav; auto kopš 2026. gada aprīļa ir tirdzniecībā un, iespējams, maz lietots.",
      "Sludinājuma cena kopš 2026. gada aprīļa samazināta no 21 200 € līdz 16 400 € (par 23 %), tāpēc ir vērts noskaidrot iemeslu.",
      "Sludinājuma fotogrāfijās redzamas rūsas pazīmes, tāpēc klātienē īpaši jāapskata sliekšņi, riteņu arkas un virsbūves apakša.",
    ]);
    expect(alerts.every((a) => isCodeProtectedSentence(a.sentence))).toBe(true);
  });

  it("bez iemesla neieliek: derīga apskate, mazs kritums, rūsa noliegta vai tikai risks", () => {
    expect(
      buildSummaryAlerts({ nextInspectionDate: "30.04.2027", priceHistory: [row("01.12.2026", 9500), row("01.10.2026", 10000)], photoPlain: "Rūsas pazīmes nav redzamas.", now }),
    ).toEqual([]);
    expect(buildSummaryAlerts({ now })).toEqual([]);
    expect(photoTextShowsRust("Iespējama korozija zem plastmasas.")).toBe(false);
  });

  it("ieliek pirms riska rindkopas, idempotenti; B2B un operatora tekstā neieliek", () => {
    const t = "Datos ir punkts, kas jāpārbauda: bojājumi.\n\nAuto kopš 2016. gada ir Latvijā.\n\nDzinējam jāpārbauda zobsiksna.";
    const out = postprocessSummaryText(t, { variant: "PRIVĀTS", alerts });
    const p = out.split("\n\n");
    expect(p).toHaveLength(4);
    expect(p[2]).toBe(alerts.map((a) => a.sentence).join(" "));
    expect(p[3]).toContain("zobsiksna");
    expect(postprocessSummaryText(out, { variant: "PRIVĀTS", alerts })).toBe(out);
    expect(withoutSummaryAlerts(out)).toBe(t);
    expect(postprocessSummaryText(t, { variant: "B2B", alerts })).not.toContain("€");
    expect(postprocessSummaryText(t, { variant: "PRIVĀTS", alerts, manualPlain: t })).not.toContain("€");
  });
});
