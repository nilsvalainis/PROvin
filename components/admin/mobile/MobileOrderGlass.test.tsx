import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { AdminMobileActionDock } from "@/components/admin/mobile/AdminMobileChrome";
import { AdminMobileGlassSaveStatus } from "@/components/admin/mobile/AdminMobileGlass";
import { BottomBar } from "@/components/admin/ios/ui";
import { MobileOrderMoreList, type MobileOrderMoreGroup } from "@/components/admin/mobile/MobileOrderMoreSheet";
import { renderHtml, renderText } from "@/lib/test-render";

const src = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), "utf8");

describe("Pasūtījuma apakšējā stikla josla (22.11 makets v2)", () => {
  const dock = (glass: boolean) => (
    <AdminMobileActionDock
      glass={glass}
      actions={[
        { id: "vin", label: "Kopēt VIN", icon: "kopet" },
        { id: "scan", label: "VIN SCAN", icon: "vinParbaude" },
        { id: "pdf", label: "PDF", icon: "pdf" },
        { id: "send", label: "Sūtīt", icon: "sutit", primary: true },
      ]}
      more={() => undefined}
    />
  );

  it("5 vietas vienā joslā: Kopēt VIN · VIN SCAN · PDF · Sūtīt · Vairāk; «Sūtīt» zils", () => {
    const html = renderHtml(dock(true));
    expect(html).toContain('class="amx-dock5 pointer-events-auto min-w-0 flex-1"');
    expect(renderText(dock(true))).toBe("Kopēt VIN VIN SCAN PDF Sūtīt Vairāk");
    expect(html).toMatch(/aria-label="Sūtīt" class="am-press" data-amx-primary="true"/);
    // Nav melnā apļa ārpus joslas.
    expect(html).not.toContain("h-14 w-14");
    expect(html).toContain("md:hidden amx");
  });

  it("bez `glass` vecais izskats nemainās (citas lapas)", () => {
    const html = renderHtml(dock(false));
    expect(html).not.toContain("amx-dock5");
    expect(html).toContain("h-14 w-14");
  });

  it("pasūtījuma josla: viena melna galvenā poga «Sūtīt», kas atver abas sūtīšanas darbības", () => {
    const bar = renderHtml(
      <BottomBar
        label="Pasūtījuma darbības"
        actions={[
          { id: "pdf", label: "PDF", icon: "doc", onClick: () => undefined },
          { id: "send", label: "Sūtīt", icon: "send", onClick: () => undefined, primary: true },
        ]}
      />,
    );
    expect(bar.match(/barPri/g)).toHaveLength(1);
    expect(bar).toMatch(/barPri[^>]*aria-label="Sūtīt"/);
    const ws = src("components/admin/OrderDetailWorkspace.tsx");
    const send = ws.slice(ws.indexOf("<OrderSendSheet"), ws.indexOf("/>", ws.indexOf("<OrderSendSheet")));
    for (const label of ["Sūtīt dīlera datus klientam", "Sūtīt atskaiti", "Nosūtīt klientam pielikumus"]) expect(send).toContain(`label: "${label}"`);
  });
});

describe("«Vairāk» lapa - saraksts ar nosaukumiem", () => {
  const groups: MobileOrderMoreGroup[] = [
    {
      id: "report",
      label: "Atskaite",
      items: [
        { id: "pdf", label: "Ģenerēt PDF", sub: "LV · EN · RU · DE", onClick: () => undefined },
        { id: "send-report", label: "Sūtīt atskaiti", onClick: () => undefined },
      ],
    },
    {
      id: "tools",
      label: "Rīki",
      items: [
        { id: "listing", label: "Sludinājums", href: "https://www.ss.com/x", disabled: false },
        { id: "plate", label: "Kopēt reģ. numuru", disabled: true, onClick: () => undefined },
        { id: "gone", label: "Paslēpts", hidden: true },
      ],
    },
    { id: "empty", label: "Tukša", items: [{ id: "x", label: "X", hidden: true }] },
  ];

  it("grupas ar virsrakstiem, rindas ar nosaukumiem; paslēptās un tukšās grupas nerāda", () => {
    const t = renderText(<MobileOrderMoreList groups={groups} />);
    expect(t).toBe("Atskaite Ģenerēt PDF LV · EN · RU · DE Sūtīt atskaiti Rīki Sludinājums Kopēt reģ. numuru");
    const html = renderHtml(<MobileOrderMoreList groups={groups} />);
    expect(html).toMatch(/<a [^>]*href="https:\/\/www\.ss\.com\/x"[^>]*target="_blank"/);
    expect(html).toMatch(/disabled=""[^>]*data-ios-row="plate"/);
  });

  it("darba vietas «Vairāk» satur visas iepriekšējās izvēlnes darbības", () => {
    const ws = src("components/admin/OrderDetailWorkspace.tsx");
    for (const label of [
      "Sagatavot melnrakstu",
      "Ģenerēt PDF",
      "Sūtīt atskaiti",
      "Drukājamā versija",
      "FLASH MAX",
      "Copilot",
      "Biežās frāzes",
      "WhatsApp klientam",
      "Sludinājums",
      "Kopēt reģ. numuru",
      "Pāriet uz kopsavilkumu",
      "Saglabāt tagad",
      "OneAuto / dīlera dati",
      "ASV vēsture",
      "JoJ",
      "Speckr",
    ]) {
      expect(ws).toContain(`label: "${label}"`);
    }
    expect(ws).toContain("<MobileOrderMoreSheet open={mobileMore}");
  });
});

describe("Galvenes saglabāšanas statuss", () => {
  it("Saglabāts / Saglabā… / Nav saglabāts (sarkans)", () => {
    expect(renderText(<AdminMobileGlassSaveStatus saved />)).toBe("Saglabāts");
    expect(renderText(<AdminMobileGlassSaveStatus saved={false} busy />)).toBe("Saglabā…");
    const err = renderHtml(<AdminMobileGlassSaveStatus saved={false} failed />);
    expect(err).toContain("amx-save amx-save--err");
    expect(err).toContain("Nav saglabāts");
    expect(err).not.toContain("disabled");
  });

  it("galvene nav sticky un ir tikai telefonā", () => {
    const kit = src("components/admin/ios/ios.module.css");
    expect(kit).not.toMatch(/position:\s*sticky/);
    const css = src("app/admin/mobile/order-glass.css");
    expect(css).not.toMatch(/position:\s*sticky/);
    expect(css.trim().startsWith("/*")).toBe(true);
    // Visi noteikumi telefona media vaicājumā.
    const body = css.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    expect(body.startsWith("@media (max-width: 767px) {")).toBe(true);
    expect(src("app/admin/layout.tsx")).toContain('import "./mobile/order-glass.css";');
  });
});
