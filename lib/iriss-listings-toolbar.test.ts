import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const listClient = readFileSync("components/admin/IrissSludinajumiListClient.tsx", "utf8");
const sidebar = readFileSync("components/admin/AdminSidebar.tsx", "utf8");
const irissNav = readFileSync("components/admin/IrissAdminSidebarNav.tsx", "utf8");
const search = readFileSync("lib/admin-global-search.ts", "utf8");
const status = readFileSync("components/admin/iriss-sludinajumi/IrissSludinajumiSourceStatusPanel.tsx", "utf8");
const panelLib = readFileSync("lib/iriss-listings-panel.ts", "utf8");
const card = readFileSync("components/admin/IrissListingVehicleCard.tsx", "utf8");
const specGrid = readFileSync("components/admin/IrissListingCardSpecGrid.tsx", "utf8");
const chips = readFileSync("components/admin/IrissListingOrderChips.tsx", "utf8");

describe("IRISS listings toolbar", () => {
  it("renames the view to Sludinājumi and keeps old search keywords", () => {
    expect(sidebar).toContain('irissList: "Sludinājumi"');
    expect(irissNav).toContain("Sludinājumi");
    expect(search).toContain('title: "Sludinājumi"');
    expect(search).toContain("klientu filtri");
  });

  it("avotu statuss bez servera noslēpumiem", () => {
    expect(panelLib).toContain("Tikai manuāli, maksas");
    expect(status).toContain("Pieslēgts servera iestatījumos");
    expect(status).not.toContain("ECARSTRADE_USER");
    expect(status).toContain("Marža");
    expect(status).not.toMatch(/>Margin</);
  });

  it("keeps grid specs, source labels and mobile order chips readable", () => {
    expect(specGrid).toContain('layout === "grid"');
    expect(specGrid).toContain("gap-x-4");
    // Vērtības aplaužas šūnā (nevis uzklājas kaimiņam planšetē); skaitļi ar nbsp paliek kopā.
    expect(specGrid).toContain("break-words");
    expect(specGrid).not.toContain("whitespace-nowrap");
    expect(card).toContain("LISTING_PLATFORM_LABEL");
    expect(card).not.toContain('ecarstrade: "ECARSTRADE"');
    expect(card).toContain("flex-nowrap items-center justify-end");
    expect(chips).toContain("flex-col");
    expect(chips).toContain("sm:flex-row");
  });

  it("keeps listing card create actions on one nowrap row without Pievienot radaram", () => {
    expect(card).toContain("IrissListingCardActions");
    expect(card).not.toContain("Izveidot pasūtījumu");
    expect(card).not.toContain("Pievienot radaram");
    expect(listClient).toContain("onCreateRadar");
    expect(listClient).toContain("irissScanSeedFromListing");
    expect(listClient).toContain("listingClientMatchRows");
  });
});

