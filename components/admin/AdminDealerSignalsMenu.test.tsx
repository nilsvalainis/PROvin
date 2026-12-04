import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  AdminDealerSignalsMenu,
  DealerSignalsAddMenu,
  DealerSignalsEditor,
  dealerSignalsEditorView,
} from "@/components/admin/AdminDealerSignalsMenu";

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

describe("«Signāli» admin bloks", () => {
  it("poga (Nils 29.11): ar signāliem PDF - spilgti sarkana ar skaitu, bez signāliem - parastā", () => {
    // Nav saglabāta stāvokļa, dati atrod 2 signālus -> noklusējumā ieslēgts, sarkana, «2».
    const auto = renderToStaticMarkup(
      <AdminDealerSignalsMenu toneClass="neutral-x" state={undefined} detect={() => ["incidents", "us_history"]} onChange={() => {}} />,
    );
    expect(auto).toContain("Signāli");
    expect(auto).toContain('data-dealer-signals-active="true"');
    expect(auto).toContain("bg-[#DC2626] text-white");
    expect(auto).not.toContain("neutral-x");
    expect(auto).toContain('data-dealer-signals-count="2"');
    expect(auto).toMatch(/rounded-full bg-white[^"]*text-\[#DC2626\]">2</);
    // Nekas nav atrasts -> parastā poga bez skaita.
    const none = renderToStaticMarkup(
      <AdminDealerSignalsMenu toneClass="neutral-x" state={undefined} detect={() => []} onChange={() => {}} />,
    );
    expect(none).toContain('data-dealer-signals-active="false"');
    expect(none).toContain("neutral-x");
    expect(none).not.toContain("data-dealer-signals-count");
    expect(none).not.toContain("bg-[#DC2626]");
    // Admins izslēdzis slēdzi -> parastā (izvēle paliek arī ar datiem).
    const off = renderToStaticMarkup(
      <AdminDealerSignalsMenu
        toneClass="neutral-x"
        state={{ enabled: false, items: [{ kind: "incidents", checked: true }], known: ["incidents"] }}
        detect={() => ["incidents"]}
        onChange={() => {}}
      />,
    );
    expect(off).toContain('data-dealer-signals-active="false"');
    expect(off).not.toContain("data-dealer-signals-count");
    // Skaitā tikai ķeksētie.
    const one = renderToStaticMarkup(
      <AdminDealerSignalsMenu
        toneClass=""
        state={{ enabled: true, items: [{ kind: "incidents", checked: true }, { kind: "us_history", checked: false }] }}
        detect={() => []}
        onChange={() => {}}
      />,
    );
    expect(one).toContain('data-dealer-signals-count="1"');
  });

  it("vēl nesaglabāts (Nils 29.11): atrastie signāli ķeksēti, slēdzis «Ir PDF», priekšskatā sadaļa", () => {
    const view = dealerSignalsEditorView(undefined, () => ["mileage_mismatch", "auction_photos"]);
    expect(view.enabled).toBe(true);
    expect(view.items.every((i) => i.checked)).toBe(true);
    const html = renderToStaticMarkup(<DealerSignalsEditor state={view} onChange={() => {}} onRegenerate={() => {}} />);
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Ir PDF");
    expect(html).not.toContain("Sadaļa nav PDF");
    expect(html).toContain("Iespējama odometra korekcija");
    expect(html).toContain("Pārģenerēt no datiem");
    expect(html.match(/data-dealer-signal-row=/g)).toHaveLength(2);
  });

  it("admina izslēgtais slēdzis paliek izslēgts", () => {
    const view = dealerSignalsEditorView({ enabled: false, items: [{ kind: "incidents", checked: true }] }, () => ["incidents"]);
    expect(view.enabled).toBe(false);
    const html = renderToStaticMarkup(<DealerSignalsEditor state={view} onChange={() => {}} onRegenerate={() => {}} />);
    expect(html).toContain("Nav PDF");
    expect(html).toContain("Sadaļa nav PDF");
  });

  it("telefonā: «Signāli» rinda sarkana ar skaitu no efektīvā stāvokļa", () => {
    const src = read("components/admin/AdminOrderMobileDock.tsx");
    expect(src).toContain("dealerSignalsActiveCount(signalsView)");
    expect(src).toContain("signalsCount > 0 ? sheetRowSignalsActive : sheetRow");
    expect(src).toContain("<DealerSignalsCountBadge count={signalsCount} touch />");
    expect(src).toContain("dealerSignalsEditorView(dealerSignals, detectDealerSignals)");
  });

  it("ieslēgts: priekšskatā sarkanā nobraukuma rinda un audita saite", () => {
    const html = renderToStaticMarkup(
      <DealerSignalsEditor
        state={{
          enabled: true,
          items: [
            { kind: "mileage_mismatch", checked: true },
            { kind: "incidents", checked: false },
          ],
        }}
        onChange={() => {}}
        onRegenerate={() => {}}
      />,
    );
    expect(html).toContain("Ir PDF");
    expect(html).toMatch(/class="bg-\[#FDECEC\] text-\[#0F172A\]" data-dealer-signal-preview-row="mileage_mismatch"/);
    expect(html).not.toContain('data-dealer-signal-preview-row="incidents"');
    expect(html).toContain("Detalizētu pārbaudi piedāvā PROVIN AUDITS");
    expect(html).not.toContain("Pasūtīt PROVIN AUDITU");
  });

  it("bez signāliem - sarkans «Nav signālu»", () => {
    const html = renderToStaticMarkup(
      <DealerSignalsEditor state={{ enabled: false, items: [] }} onChange={() => {}} onRegenerate={() => {}} />,
    );
    expect(html).toContain("Nav signālu");
  });

  it("pasūtījuma darba zonā: bloks blakus «+ Extra», saglabā workspace laukā, e-pasta karogs", () => {
    const src = read("components/admin/OrderDetailWorkspace.tsx");
    expect(src).toMatch(/<AdminDealerExtraMenu[\s\S]{0,300}<AdminDealerSignalsMenu/);
    expect(src).toContain("updateWs({ dealerSignals: dealerSignalsWithKnown(next, detectDealerSignalKindsRef.current()) })");
    // Nils 29.11: PDF, sūtīšana un faktu pārbaude lieto efektīvo stāvokli (noklusējums ieslēgts).
    expect(src).toContain("dealerSignalsOn: dealerSignalsSectionOn(dealerSignalsView)");
    expect(src).toContain("dealerSignals: dealerSignalsView,");
    expect(src).toContain("const dealerSignalsForPdf: DealerSignalsState | null = dealerOnly ? dealerSignalsNow() : null;");
    expect(src).toContain("dealerSignals: opts?.dealerOnly ? dealerSignalsNow() : null,");
    expect(src).toContain("dealerSignalsSectionOn(dealerSignalsNow())");
    expect(src).not.toMatch(/wsPersistRef\.current\.dealerSignals \?\? null/);
  });

  it("priekšskats klienta valodā: labotā teksta tulkojums (saglabātais), LV lauks paliek rediģējams", () => {
    const src = "Ieraksti liecina par virsbūves remontu";
    const state = {
      enabled: true,
      items: [
        {
          kind: "incidents" as const,
          checked: true,
          text: src,
          tr: { en: { src, text: "Records indicate body repair" } },
        },
      ],
    };
    const html = renderToStaticMarkup(
      <DealerSignalsEditor state={state} previewLang="en" onChange={() => {}} onRegenerate={() => {}} />,
    );
    expect(html).toContain("Signals beyond dealer data");
    expect(html).toContain("Records indicate body repair");
    expect(html).toContain("A detailed check is available with PROVIN AUDITS");
    expect(html).toContain("data-dealer-signals-preview-lang");
    // Teksta lauks - latviski (admins labo LV).
    expect(html).toContain(`>${src}</textarea>`);
    // Bez tulkojuma (vēl nav pieprasīts) priekšskatā standarta teksts, nekad LV.
    const noTr = renderToStaticMarkup(
      <DealerSignalsEditor
        state={{ enabled: true, items: [{ kind: "incidents", checked: true, text: src }] }}
        previewLang="ru"
        onChange={() => {}}
        onRegenerate={() => {}}
      />,
    );
    expect(noTr).toContain("По этому автомобилю доступны записи о происшествиях");
    expect(noTr.split(src).length - 1).toBe(1);
  });

  it("darba zona padod klienta valodu un sesiju priekšskata tulkojumam (galddators un telefons)", () => {
    const src = read("components/admin/OrderDetailWorkspace.tsx");
    expect(src).toMatch(/<AdminDealerSignalsMenu[\s\S]{0,200}previewLang=\{orderClientLang\}/);
    expect(src).toContain("dealerSignalsPreviewLang={orderClientLang}");
  });
});

describe("«+ Pievienot signālu» (Nils 27.11)", () => {
  it("redaktorā poga; manuālā rinda ar atzīmi un noņemšanu, automātiskā - bez", () => {
    const html = renderToStaticMarkup(
      <DealerSignalsEditor
        state={{
          enabled: false,
          items: [
            { kind: "special_status", checked: true, manual: true },
            { kind: "incidents", checked: true },
          ],
        }}
        onChange={() => {}}
        onRegenerate={() => {}}
      />,
    );
    expect(html).toContain("+ Pievienot signālu");
    expect(html.match(/data-dealer-signal-manual/g)).toHaveLength(1);
    expect(html).toContain('data-dealer-signal-remove="special_status"');
    expect(html).not.toContain('data-dealer-signal-remove="incidents"');
  });

  it("izvēlne: visi tipi, esošie neaktīvi, sarkanie tipi sarkanā", () => {
    const html = renderToStaticMarkup(
      <DealerSignalsAddMenu state={{ enabled: false, items: [{ kind: "incidents", checked: true }] }} onAdd={() => {}} />,
    );
    expect(html.match(/data-dealer-signals-add-kind=/g)).toHaveLength(8);
    expect(html).toMatch(/disabled="" data-dealer-signals-add-kind="incidents"/);
    expect(html).not.toMatch(/disabled="" data-dealer-signals-add-kind="mileage_mismatch"/);
    expect(html).toContain("Nobraukuma nesakritība");
    expect(html).toContain("ASV vēsture");
    expect(html).toContain("Īpaša statusa ieraksts");
    // Nils 29.11: manuāli pievienots īpašs statuss bez veida - oranžs; negadījumi sarkani; reģistrs zils.
    expect(html).toMatch(/data-dealer-signals-add-kind="special_status" class="[^"]*text-\[#B45309\]/);
    expect(html).toMatch(/data-dealer-signals-add-kind="mileage_mismatch" class="[^"]*text-\[#B42318\]/);
    expect(html).toMatch(/data-dealer-signals-add-kind="foreign_registry" class="[^"]*text-\[#0061D2\]/);
    expect(html).toMatch(/data-dealer-signals-add-kind="archive_photos" class="[^"]*text-\[#15803D\]/);
    expect(html).toMatch(/data-dealer-signals-add-kind="auction_photos" class="[^"]*text-\[#15803D\]/);
    expect(html).toContain("Arhīva fotogrāfijas");
    expect(html).toContain("Papildu vēstures ieraksti");
  });
});

describe("Brīvs ieraksts un labojams nosaukums (Nils 01.12, B13)", () => {
  it("izvēlnē «Brīvs ieraksts»; katrai rindai labojams nosaukums; brīvajai - noņemšana", () => {
    const menu = renderToStaticMarkup(
      <DealerSignalsAddMenu state={{ enabled: true, items: [] }} onAdd={() => {}} onAddCustom={() => {}} />,
    );
    expect(menu).toContain('data-dealer-signals-add-kind="custom"');
    expect(menu).toContain("Brīvs ieraksts");
    const html = renderToStaticMarkup(
      <DealerSignalsEditor
        state={{
          enabled: true,
          items: [
            { kind: "incidents", checked: true, title: "Bojājumu vēsture" },
            { kind: "custom", id: "c1", checked: true, manual: true, title: "Servisa atsaukums", text: "Ražotājs izsludinājis atsaukumu" },
          ],
        }}
        onChange={() => {}}
        onRegenerate={() => {}}
      />,
    );
    expect(html).toContain('data-dealer-signal-title-input="incidents"');
    expect(html).toContain('value="Bojājumu vēsture"');
    expect(html).toContain('data-dealer-signal-title-input="custom:c1"');
    expect(html).toContain('data-dealer-signal-remove="custom:c1"');
    // Priekšskatā (kā PDF) - labotie nosaukumi.
    expect(html).toMatch(/data-dealer-signal-preview-row="incidents"[\s\S]*?Bojājumu vēsture/);
    expect(html).toMatch(/data-dealer-signal-preview-row="custom:c1"[\s\S]*?Servisa atsaukums/);
  });

  it("darba zona: «Signāli» lieto VIN SCAN kartītes jaunāko ierakstu un AutoDNA priekšpārbaudi (A5)", () => {
    const src = read("components/admin/OrderDetailWorkspace.tsx");
    expect(src).toContain("vinScan: vinScanLive ?? payload.vinScan ?? null,");
    expect(src).toContain("onRecordChange={setVinScanLive}");
    expect(src).toContain("onAutodnaPrecheck={onAutodnaPrecheck}");
  });
});
