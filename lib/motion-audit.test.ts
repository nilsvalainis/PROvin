import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Atvērti MOT parādi (tikai statuss «Atvērts» docs/audits/motion.md).
 */
export const MOTION_KNOWN_DEBT_COUNT = 3;

const motionAuditMd = readFileSync(new URL("../docs/audits/motion.md", import.meta.url), "utf8");

function readRepo(rel: string) {
  return readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
}

describe("motion audit dokumentācija", () => {
  it("saskaita tikai atvērtos MOT (Status solis 2: Atvērts)", () => {
    const open = [...motionAuditMd.matchAll(/\*\*Status \(solis 2\):\*\* Atvērts/g)];
    expect(open.length).toBe(MOTION_KNOWN_DEBT_COUNT);
  });
});

describe("motion audit solis 2 labojumi", () => {
  it("AzvinHero un Tp5DesktopFeatureIconRow lieto useReducedMotion", () => {
    const azvin = readRepo("components/demo/azvin/AzvinHero.tsx");
    const tp5 = readRepo("components/test-pricing-5/Tp5DesktopFeatureIconRow.tsx");
    expect(azvin).toMatch(/useReducedMotion/);
    expect(tp5).toMatch(/useReducedMotion/);
  });

  it("IRISS pasūtījumu saraksts respektē PRM framer slāni", () => {
    const client = readRepo("components/admin/IrissPasutijumiListClient.tsx");
    const row = readRepo("components/admin/IrissPasutijumiListRow.tsx");
    expect(client).toMatch(/MotionConfig[\s\S]*reducedMotion="user"/);
    expect(row).toMatch(/useReducedMotion/);
  });

  it("hero-v6 urgent panel un expand ir PRM blokā", () => {
    const css = readRepo("components/home/v6/hero-v6.module.css");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.urgentPanel/);
    expect(css).toMatch(/\.expand[\s\S]*transition: none/);
  });

  it("admin skeleton pulse izmanto motion-reduce:animate-none", () => {
    expect(readRepo("app/admin/loading.tsx")).toMatch(/motion-reduce:animate-none/);
    expect(readRepo("app/admin/iriss/loading.tsx")).toMatch(/motion-reduce:animate-none/);
  });

  it("piedavajumi slēdži un waybill progress ir PRM CSS", () => {
    const pied = readRepo("components/iriss-piedavajumi/piedavajumi.css");
    expect(pied).toMatch(/\.pde-sw::after[\s\S]*transition: none/);
    const wb = readRepo("components/admin/IrissWaybillMobileForm.module.css");
    expect(wb).toMatch(/\.mf \.prog span[\s\S]*transition: none/);
  });

  it("Lenis izslēdz anchor smooth ritināšanu pie PRM", () => {
    const lenis = readRepo("components/providers/LenisProvider.tsx");
    expect(lenis).toMatch(/anchors: !reducedMotion/);
  });

  it("loģistikas CSS ir lokāls PRM bloks", () => {
    const css = readRepo("app/admin/iriss/logistika/iriss-logistika.css");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(css).toMatch(/iriss-log-spin[\s\S]*animation: none/);
  });
});

describe("motion audit atvērts parāds (it.todo)", () => {
  it.todo("MOT-003: tp5 brand idle pulse - «lēmums Claude/Nils» vai PRM CSS.");
  it.todo("MOT-016: Publiskā @view-transition { navigation: auto } - «lēmums Claude/Nils».");
  it.todo("MOT-018: AdminCollapsibleShell grid-template-rows - «lēmums Claude/Nils».");
});