import { describe, expect, it } from "vitest";
import { buildDealerSendMessage } from "@/lib/dealer-send-message";
import { regenerateDealerSignals, type DealerSignalsState } from "@/lib/dealer-signals";
import {
  dealerEmailSignalRows,
  EMAIL_SIGNAL_DOT_COLORS,
  emailSignalDot,
  parseEmailSignalRows,
} from "@/lib/email/dealer-email-signals";
import { dealerDataOperatorMessageEmailHtml } from "@/lib/email/html-templates";
import type { ClientReportLang } from "@/lib/client-report-i18n";

/** Tikai izdomāti dati (repo ir publisks): nekādu klientu vārdu / e-pastu. */
const VIN = "WVWZZZ3CZJE000000";
const OFFER = { url: "https://www.provin.lv/lv/papildinajums/upk_demo", priorCents: 2499, chargeCents: 7999, targetCents: 10498 };

function state(): DealerSignalsState {
  const base = regenerateDealerSignals(undefined, {
    kinds: ["mileage_mismatch", "incidents", "auction_photos", "foreign_registry"],
    photos: { auction_photos: 14 },
  } as never);
  return { ...base, enabled: true };
}

function html(lang: ClientReportLang, withSignals: boolean): string {
  const msg = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: VIN, offer: OFFER, lang });
  return dealerDataOperatorMessageEmailHtml({
    text: msg.text,
    lang,
    context: {
      situation: "ready",
      productKind: "dealer",
      vin: VIN,
      car: "Volkswagen Passat 2.0 TDI",
      offerExpiresAt: "2026-12-22T10:00:00.000Z",
      ...(withSignals ? { signals: dealerEmailSignalRows(state(), lang) } : {}),
    },
  });
}

/** Etiķetes (pelēkā kapsula) sākums. */
const TAG_OPEN = 'class="c-tile c-ink" style="display:inline-block;white-space:nowrap';

/** Visas `color:` vērtības tekstam (ne fonam / malai). */
function textColors(h: string): string[] {
  return [...h.matchAll(/(?<![-\w])color:\s*(#[0-9a-fA-F]{3,8}|[a-z]+)/g)].map((m) => m[1]!.toLowerCase());
}

describe("«Dati gatavi» e-pasts - makets A5a", () => {
  it("signālu rindas: punkts ar pareizo krāsu katram tipam", () => {
    const rows = dealerEmailSignalRows(state(), "lv");
    const byTitle = Object.fromEntries(rows.map((r) => [r.title, r]));
    expect(byTitle["Nobraukuma nesakritība"]?.dot).toBe("red");
    expect(byTitle["Bojājumu ieraksti"]?.dot).toBe("red");
    expect(byTitle["Izsoļu fotogrāfijas"]?.dot).toBe("blue");
    expect(byTitle["Citas valsts reģistra dati"]?.dot).toBe("blue");
    expect(emailSignalDot("orange")).toBe("yellow");
    expect(emailSignalDot("green")).toBe("blue");
    expect(emailSignalDot("neutral")).toBe("grey");
    const out = html("lv", true);
    for (const dot of ["red", "blue"] as const) {
      const color = EMAIL_SIGNAL_DOT_COLORS[dot];
      expect(out).toContain(
        `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:${color};`,
      );
    }
  });

  it("dzeltenais punkts (jāpārbauda) - oranžs signāls", () => {
    const st = state();
    const withOrange: DealerSignalsState = {
      ...st,
      items: [...st.items, { kind: "us_history", checked: true }],
    };
    const rows = dealerEmailSignalRows(withOrange, "lv");
    const us = rows.find((r) => r.title === "ASV vēsture");
    expect(us?.dot).toBe("yellow");
    expect(us?.tag).toBe("jāpārbauda");
    const out = dealerDataOperatorMessageEmailHtml({
      text: "Labdien!\n\nJau samaksāts: 24,99 €\nPiemaksa: 79,99 €\nKopā: 104,98 €\n\nApmaksāt: https://www.provin.lv/lv/papildinajums/upk_x",
      context: { situation: "ready", productKind: "dealer", vin: VIN, signals: rows },
    });
    expect(out).toContain(`background-color:${EMAIL_SIGNAL_DOT_COLORS.yellow};`);
  });

  it("foto signālam etiķetē ~N foto", () => {
    const rows = dealerEmailSignalRows(state(), "lv");
    expect(rows.find((r) => r.title === "Izsoļu fotogrāfijas")?.tag).toBe("~14 foto");
  });

  it("nav krāsaina teksta: color tikai melns / pelēks / balts uz pogas, krāsa tikai punktā un zilajā pogā", () => {
    // Logo «VIN» (#0066ff) ir zīmols; pārējais teksts - melns / pelēks, balts uz zilās pogas.
    const allowed = new Set(["#16181d", "#646b76", "#2a2d34", "#ffffff", "#7b828d", "#0066ff"]);
    for (const lang of ["lv", "en", "ru", "de"] as const) {
      const out = html(lang, true);
      for (const c of textColors(out.slice(out.indexOf("<body")))) {
        expect(allowed.has(c), `${lang}: ${c}`).toBe(true);
      }
      const offerPart = out.slice(out.indexOf(TAG_OPEN), out.length);
      expect(offerPart).not.toMatch(/(?<!background-)color:#(f59e0b|2563eb|dc2626|9aa1ac)/i);
      // Punkta krāsas parādās tikai kā background-color.
      for (const col of Object.values(EMAIL_SIGNAL_DOT_COLORS)) {
        expect(out.slice(out.indexOf("<body")).match(new RegExp(`(?<!background-)color:${col}`))).toBeNull();
      }
    }
  });

  it("nav avotu nosaukumu un nav «Kopā» lielās summas", () => {
    for (const lang of ["lv", "en", "ru", "de"] as const) {
      const out = html(lang, true);
      expect(out).not.toMatch(/autodna|carfax|car\s*vertical|carvertical|e\.?csdd|thecarapi|ltab|autobid|openlane|auto1|mobile\.de|ecarstrade/i);
      expect(out).not.toMatch(/Kopā|Total:|Gesamt|Итого/);
      expect(out).not.toContain("104,98");
      expect(out).not.toContain("104,98&nbsp;€");
    }
  });

  it("izkārtojums: statusa bloks, poga uz esošo saiti ar cenu, kartīte ar signālu rindām", () => {
    const out = html("lv", true);
    expect(out).toContain("Dīlera dati");
    expect(out).toContain("Dati gatavi");
    expect(out).toContain("Volkswagen Passat 2.0 TDI");
    expect(out).toContain(`VIN <span`);
    expect(out).toContain("Piedāvājums šim auto");
    expect(out).toContain("PROVIN AUDITS šim auto");
    expect(out).toContain("Citos datos par šo auto redzējām signālus. AUDITĀ tos pārbaudīsim:");
    expect(out).toContain(`href="${OFFER.url}"`);
    expect(out).toContain("Pasūtīt PROVIN AUDITU - 79,99&nbsp;€");
    expect(out).toContain("Sludinājuma un risku analīze");
    expect(out).toContain("Saite derīga līdz 22.12.2026");
  });

  it("bez signāliem - ieguvumu rindas ar ikonām, bez punktiem", () => {
    const out = html("lv", false);
    expect(out).toContain("Negadījumi un nobraukums");
    expect(out).toContain("Izsoļu arhīvi");
    expect(out).not.toContain(TAG_OPEN);
    expect(out).not.toContain("border-radius:50%");
  });

  it("e-pasta drošs HTML: tabulas, inline stili, PNG ikonas, bez SVG / JS / data:", () => {
    const out = html("lv", true);
    expect(out).not.toMatch(/<svg|<script|data:/i);
    expect(out).toContain('role="presentation"');
    const imgs = [...out.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]!);
    expect(imgs.length).toBeGreaterThan(3);
    for (const src of imgs) expect(src).toMatch(/^https:\/\/www\.provin\.lv\/email\/[a-z-]+\.png$/);
    expect(out).not.toMatch(/[–—]/);
  });

  it("visas valodas: kartīte klienta valodā, poga uz esošo saiti", () => {
    const expected: Record<string, { title: string; cta: string }> = {
      en: { title: "PROVIN AUDIT for this car", cta: "Order PROVIN AUDIT - 79,99&nbsp;€" },
      ru: { title: "PROVIN AUDIT для этого авто", cta: "Заказать PROVIN AUDIT - 79,99&nbsp;€" },
      de: { title: "PROVIN AUDIT für dieses Fahrzeug", cta: "PROVIN AUDIT bestellen - 79,99&nbsp;€" },
    };
    for (const lang of ["en", "ru", "de"] as const) {
      const out = html(lang, true);
      expect(out, lang).toContain(expected[lang]!.title);
      expect(out, lang).toContain(expected[lang]!.cta);
      expect(out, lang).toContain('href="https://www.provin.lv/lv/papildinajums/upk_demo"');
    }
  });

  it("nav piedāvājuma - nav kartītes (nemainīta loģika: sūdzētājiem / atmaksām piedāvājumu nerāda)", () => {
    const msg = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: VIN, lang: "lv" });
    const out = dealerDataOperatorMessageEmailHtml({
      text: msg.text,
      context: { situation: "ready", productKind: "dealer", vin: VIN, signals: dealerEmailSignalRows(state(), "lv") },
    });
    expect(out).not.toContain("PROVIN AUDITS šim auto");
    expect(out).not.toContain(TAG_OPEN);
  });

  it("servera ievads: nederīgas rindas un avotu nosaukumi tiek atmesti", () => {
    const rows = parseEmailSignalRows([
      { title: "Bojājumu ieraksti", text: "Pieejami ieraksti", dot: "red", tag: "jāpārbauda", icon: "alert-k" },
      { title: "AutoDNA ieraksts", text: "x", dot: "red" },
      { title: "Cits", text: "CARFAX dati", dot: "pink", icon: "evil" },
      null,
      { title: "" },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ dot: "red", icon: "alert-k" });
    expect(rows[1]).toMatchObject({ title: "Cits", text: "", dot: "grey", icon: "alert-k" });
    expect(parseEmailSignalRows("x")).toEqual([]);
    expect(parseEmailSignalRows(Array.from({ length: 30 }, () => ({ title: "A" })))).toHaveLength(8);
  });

  it("B2B diskrētais režīms un AUDITS e-pasts netiek skarti (nav jaunā statusa bloka)", () => {
    const out = dealerDataOperatorMessageEmailHtml({
      text: "Labdien!",
      context: { situation: "ready", productKind: "audits", vin: VIN },
    });
    expect(out).not.toContain("check-k.png");
  });
});

describe("«Dati gatavi» - faktu flīzes (Nils 16.12)", () => {
  it("flīzes ir starp statusa bloku un tekstu; skaitļi nedublējas ar ievada tekstu un statusu", () => {
    const msg = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: VIN, offer: OFFER, lang: "lv" });
    const out = dealerDataOperatorMessageEmailHtml({
      text: msg.text,
      context: {
        situation: "ready",
        productKind: "dealer",
        vin: VIN,
        facts: [
          { value: "11", label: "servisa ieraksti" },
          { value: "2024", label: "pēdējais ieraksts" },
          { value: "4", label: "eļļas maiņas" },
        ],
      },
    });
    expect(out.indexOf("Dati gatavi")).toBeLessThan(out.indexOf("servisa ieraksti"));
    expect(out.indexOf("servisa ieraksti")).toBeLessThan(out.indexOf("Labdien!"));
    expect(msg.text).not.toMatch(/servisa ieraksti|eļļas maiņ/i);
    expect(msg.text).not.toMatch(/\b11\b/);
  });
});
