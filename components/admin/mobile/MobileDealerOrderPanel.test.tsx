import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MobileDealerOrderPanelView,
  mobileDealerRecordsFromWorks,
  mobileDealerStatusSub,
  type MobileDealerOrderPanelViewProps,
} from "@/components/admin/mobile/MobileDealerOrderPanel";
import { AmxStatusIcon } from "@/components/admin/mobile/AdminMobileGlass";
import { MobileDealerSignalsRowsView } from "@/components/admin/mobile/MobileDealerSignalsRows";
import { adminIngestFromDealerJob } from "@/lib/admin-mobile-ingest";
import { renderHtml, renderText } from "@/lib/test-render";

const noop = () => undefined;
const src = (rel: string) => readFileSync(path.resolve(__dirname, "..", "..", "..", rel), "utf8");

function props(p: Partial<MobileDealerOrderPanelViewProps> = {}): MobileDealerOrderPanelViewProps {
  return {
    ingest: adminIngestFromDealerJob({ status: "done", serviceEventCount: 14 }, false),
    statusSub: "šodien 09:12 · OneAuto",
    sentLabel: "Nav nosūtīts",
    records: [
      { date: "03.2024", works: "Eļļas maiņa, filtri", km: "78 410 km" },
      { date: "04.2023", works: "Bremžu diski", km: "61 200 km" },
      { date: "11.2022", works: "Plānotā apkope", km: "64 900 km" },
      { date: "12.2021", works: "Plānotā apkope", km: "31 050 km" },
    ],
    aiFields: [
      { key: "service", title: "Servisa vēsture", text: "Apkopes veiktas regulāri." },
      { key: "comment", title: "Komentāri", text: "" },
    ],
    busy: null,
    pdfDisabled: false,
    sendDisabled: false,
    refundEnabled: false,
    refundLabel: "Atmaksa",
    rerunEnabled: true,
    rerunLabel: "Ielasīt vēlreiz",
    notice: null,
    onPdf: noop,
    onSend: noop,
    onRefund: noop,
    onRerun: noop,
    onShowAllRecords: noop,
    onEditAi: noop,
    ...p,
  };
}

describe("Dīlera pasūtījums telefonā - B1 «Darbību režģis»", () => {
  it("statusa kartīte: ielasīts · N ieraksti · laiks · OneAuto; «Nav nosūtīts» nerāda, «Nosūtīts» rāda", () => {
    const t = renderText(<MobileDealerOrderPanelView {...props()} />);
    expect(t).toContain("Ielasīts · 14 ieraksti");
    expect(t).toContain("šodien 09:12 · OneAuto");
    expect(t).not.toContain("Nav nosūtīts");
    expect(renderText(<MobileDealerOrderPanelView {...props({ sentLabel: "Nosūtīts" })} />)).toContain("Nosūtīts");
    expect(renderHtml(<MobileDealerOrderPanelView {...props()} />)).toContain('class="amx-st amx-st--ok"');
  });

  it("viena galvenā poga «Sūtīt klientam», zem tās Pārbaudīt PDF un Ielasīt vēlreiz, pārējais zem «···»", () => {
    const html = renderHtml(<MobileDealerOrderPanelView {...props()} />);
    const step = html.slice(html.indexOf('data-mobile-dealer-step="sutit"'));
    const variants = [...step.matchAll(/data-amx-variant="(\w+)"/g)].slice(0, 3).map((m) => m[1]);
    expect(variants).toEqual(["primary", "secondary", "secondary"]);
    const t = renderText(<MobileDealerOrderPanelView {...props()} />);
    expect(t.indexOf("Sūtīt klientam")).toBeLessThan(t.indexOf("Pārbaudīt PDF"));
    expect(t.indexOf("Pārbaudīt PDF")).toBeLessThan(t.indexOf("Ielasīt vēlreiz"));
    expect(t).toContain("Vairāk");
    expect(step).toMatch(/aria-expanded="false"[^>]*data-mobile-dealer-more/);
  });

  it("Atmaksa: pieejama - redzama pogu rindā; nepieejama - tikai zem «···»", () => {
    const off = renderText(<MobileDealerOrderPanelView {...props({ refundEnabled: false })} />);
    expect(off).not.toContain("Atmaksa");
    const on = renderHtml(<MobileDealerOrderPanelView {...props({ refundEnabled: true })} />);
    expect(on).toMatch(/data-amx-variant="danger"/);
    expect(on).not.toMatch(/data-amx-variant="danger" disabled=""/);
  });

  it("servisa ieraksti: pirmie 3 + «Visi N ieraksti»; 2 AI lauki ar «Labot»", () => {
    const t = renderText(<MobileDealerOrderPanelView {...props()} />);
    expect(t).toContain("Eļļas maiņa, filtri");
    expect(t).toContain("Plānotā apkope");
    expect(t).not.toContain("31 050 km");
    expect(t).toContain("Visi 4 ieraksti");
    expect(t.match(/Labot/g)?.length).toBe(2);
    expect(t).toContain("Servisa vēsture");
    expect(t).toContain("Nav teksta");
  });

  it("datu nav: sarkans statuss, «Servisa ierakstu nav», PDF neaktīvs", () => {
    const html = renderHtml(
      <MobileDealerOrderPanelView
        {...props({ ingest: adminIngestFromDealerJob({ status: "no_data" }, false), records: [], pdfDisabled: true })}
      />,
    );
    expect(html).toContain('class="amx-st amx-st--err"');
    expect(renderText(<MobileDealerOrderPanelView {...props({ records: [] })} />)).toContain("Servisa ierakstu nav");
    expect(html).toMatch(/data-amx-variant="secondary" disabled=""><svg[^]*?Pārbaudīt PDF/);
  });

  it("ieraksti no servisa tabulas: datums MM.GGGG, km ar atstarpēm, tukšās rindas izlaiž", () => {
    expect(
      mobileDealerRecordsFromWorks([
        { date: "12.03.2024", odometer: "78410", location: "", works: "Eļļas maiņa" },
        { date: "", odometer: "", location: "", works: "" },
      ]),
    ).toEqual([{ date: "03.2024", works: "Eļļas maiņa", km: "78 410 km" }]);
  });

  it("statusa laiks Rīgas laikā: šodien HH:MM · OneAuto", () => {
    const now = Date.parse("2026-11-22T10:00:00Z");
    const sub = mobileDealerStatusSub(
      {
        sessionId: "cs_1",
        vin: "X",
        status: "done",
        attempts: 1,
        createdAt: "2026-11-22T07:00:00Z",
        updatedAt: "2026-11-22T07:12:00Z",
        finishedAt: "2026-11-22T07:12:00Z",
      },
      now,
    );
    expect(sub).toBe("šodien 09:12 · OneAuto");
    expect(mobileDealerStatusSub(null, now)).toBe("");
  });

  it("statusa ikona aplī: ķeksis / krusts / griežas / punkti", () => {
    expect(renderHtml(<AmxStatusIcon state="done" />)).toContain('class="amx-sti amx-sti--done"');
    expect(renderHtml(<AmxStatusIcon state="error" />)).toContain('aria-label="Kļūda"');
    expect(renderHtml(<AmxStatusIcon state="running" />)).toContain("amx-sti--running");
    expect(renderHtml(<AmxStatusIcon state="idle" label="Nav palaists" />)).toContain('aria-label="Nav palaists"');
  });

  it("darba zona: B1 bloks tikai telefonā un tikai dīlera pasūtījumam, lapas augšā", () => {
    const w = src("components/admin/OrderDetailWorkspace.tsx");
    expect(w).toContain("{phoneStack && isDealerOrderForMobilePanel ? (");
    expect(w.indexOf("<MobileDealerOrderPanel")).toBeLessThan(w.indexOf("<AdminOrderCountryTimelineStrip"));
    // Atmaksa - tas pats noteikums kā dīlera blokā.
    expect(w).toContain("canDealerRefund={dealerCanRefund}");
    expect(w).toContain("canRefund={dealerCanRefund}");
  });

  it("stila pamats darbojas tikai telefonā (<768 px)", () => {
    const css = src("app/admin/mobile/glass.css");
    const rules = css.replace(/\/\*[^]*?\*\//g, "");
    // Visas .amx klases ir media vaicājumā; ārpus tā - tikai @keyframes.
    const outside = rules.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
    expect(outside.trim()).toBe("");
    expect(css).toContain("@media (max-width: 767px)");
    expect(src("app/admin/layout.tsx")).toContain('import "./mobile/glass.css";');
  });

  it("03.12: secība statuss -> dati -> signāli -> pārbaude -> darbības", () => {
    const html = renderHtml(
      <MobileDealerOrderPanelView {...props({ signals: <div>SIGNALU-RINDA</div>, checks: <div>RISKS</div> })} />,
    );
    const at = (k: string) => html.indexOf(`data-mobile-dealer-step="${k}"`);
    expect(at("dati")).toBeGreaterThan(html.indexOf("Ielasīts · 14 ieraksti"));
    expect(at("dati")).toBeLessThan(at("signali"));
    expect(at("signali")).toBeLessThan(at("parbaude"));
    expect(at("parbaude")).toBeLessThan(at("sutit"));
    expect(html.indexOf("SIGNALU-RINDA")).toBeLessThan(html.indexOf("RISKS"));
    expect(html.indexOf("RISKS")).toBeLessThan(html.indexOf("amx-grid2"));
    // Bez signālu tilta (piem. vecs izsaukums) sadaļu nerāda.
    expect(renderHtml(<MobileDealerOrderPanelView {...props()} />)).not.toContain('data-mobile-dealer-step="signali"');
  });

  it("03.12: «Signāli» rinda telefonā - sarkana ar skaitu, ja signāli PDF; citādi «Nav PDF»; «+ Extra» skaits", () => {
    const on = renderHtml(<MobileDealerSignalsRowsView signalsCount={3} extraCount={2} onOpenSignals={noop} onOpenExtra={noop} />);
    expect(on).toContain('data-dealer-signals-active="true"');
    expect(on).toContain("amx-row--signals-on");
    expect(on).toContain('data-dealer-signals-count="3"');
    expect(renderText(<MobileDealerSignalsRowsView signalsCount={3} extraCount={2} onOpenSignals={noop} onOpenExtra={noop} />)).toContain("2 PDF");
    const off = renderText(<MobileDealerSignalsRowsView signalsCount={0} extraCount={0} onOpenSignals={noop} onOpenExtra={noop} />);
    expect(off).toContain("Nav PDF");
    expect(off).toContain("+ Extra");
  });

  it("03.12: darba vieta padod signālu tiltu; doka «Sūtīt» atver dīlera logu (notikums)", () => {
    const w = src("components/admin/OrderDetailWorkspace.tsx");
    const panel = w.slice(w.indexOf("<MobileDealerOrderPanel"), w.indexOf("<AdminOrderCountryTimelineStrip"));
    expect(panel).toContain("detect: detectDealerSignalKinds");
    expect(panel).toContain("onChange: setDealerSignals");
    expect(panel).toContain("getExtraItems: getDealerExtraItems");
    const send = w.slice(w.indexOf("const mobileSendDealer = () => {"), w.indexOf("const mobileSendDealer = () => {") + 600);
    expect(send).toContain("new CustomEvent(MOBILE_DEALER_SEND_EVENT)");
    const p = src("components/admin/mobile/MobileDealerOrderPanel.tsx");
    expect(p).toContain("window.addEventListener(MOBILE_DEALER_SEND_EVENT, onSend)");
  });

  it("03.12: zilās/sarkanās pogas teksts nepārkrāsojas melns; režģis neiziet ārpus malas", () => {
    const css = src("app/admin/mobile/glass.css");
    expect(css).toMatch(/\.amx-btn > span \{\s*color: inherit !important;/);
    expect(css).toContain("grid-template-columns: repeat(2, minmax(0, 1fr));");
    expect(src("app/admin/mobile/order-glass.css")).toMatch(/\[data-amx-primary="true"\] span \{\s*color: inherit !important;/);
  });
});
