import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WaybillIosHome, type HomeProps } from "@/components/admin/waybill-ios/WaybillIosHome";
import { renderText } from "@/lib/test-render";

const base: HomeProps = {
  state: "ready", loadError: null, offline: false, rings: [], todo: [], suspended: false, isAdmin: true, checking: false, cooldownLeft: 0, lastCheckedIso: "", checkNote: "",
  requestRows: [], archiveCount: 3, syncing: false, sarunaUnread: 0, onSaruna: () => {}, onRing: () => {}, onNew: () => {}, onCheck: () => {}, onManual: () => {}, onTodo: () => {},
  onRequest: () => {}, onCalendar: () => {}, onArchive: () => {}, onPapers: () => {}, onRetryLoad: () => {},
};

describe("pavadzīmju sākums", () => {
  it("bez darāmā «Jārīkojas» nav, roku ieraksts un CSDD pārbaude ir", () => {
    const t = renderText(<WaybillIosHome {...base} />);
    expect(t).not.toContain("Jārīkojas");
    expect(t).toContain("Pievienot ar roku izrakstītu");
    expect(t).toContain("Pārbaudīt CSDD");
  });

  it("apturēts konts: adminam «Mēģināt vienu reizi», darbiniekam nē, jaunā pavadzīme bloķēta", () => {
    const todo = (admin: boolean) => [{ key: "s", kind: "suspended" as const, title: "CSDD konts ir apturēts", sub: "x", admin }];
    expect(renderText(<WaybillIosHome {...base} suspended todo={todo(true)} />)).toContain("Mēģināt vienu reizi");
    expect(renderText(<WaybillIosHome {...base} suspended isAdmin={false} todo={todo(false)} />)).not.toContain("Mēģināt vienu reizi");
  });

  it("nezināms rezultāts piedāvā tikai pārbaudi, nevis izrakstīšanu", () => {
    const t = renderText(<WaybillIosHome {...base} todo={[{ key: "u", kind: "unknown", title: "Nav zināms, vai pavadzīme ir izrakstīta", sub: "B192-7, Auto", requestId: "r", plate: "B192-7" }]} />);
    expect(t).toContain("Pārbaudīt CSDD");
    expect(t).not.toContain("Izrakstīt jaunu");
  });

  it("pēc pārbaudes poga ir bloķēta un saka, cik vēl jāgaida", () => {
    const t = renderText(<WaybillIosHome {...base} cooldownLeft={90_000} />);
    expect(t).toContain("Atkal varēs pārbaudīt pēc 2 min");
  });

  it("bezsaistē un ielādes kļūdā rāda skaidru tekstu", () => {
    expect(renderText(<WaybillIosHome {...base} offline />)).toContain("Nav interneta");
    expect(renderText(<WaybillIosHome {...base} state="error" loadError="x" />)).toContain("Mēģināt vēlreiz");
  });

  it("dežūras problēma: soļi, «Nedarīt», roku ieraksts un «Es risinu»; kad kāds risina - tā vārds", () => {
    const d = { key: "k1", code: "konts_noraidits", requestId: "r1", since: "", severe: true, ackBy: "", ackAt: "", text: { title: "CSDD noraidīja kontu", what: "x", waybill: "Pavadzīmes NAV izrakstītas.", steps: ["Atcel pieprasījumu", "Izraksti CSDD"], dont: ["Nespied pieslēgties"] } };
    const t = renderText(<WaybillIosHome {...base} duty={[d]} canTryOnce cancellable={() => true} />);
    expect(t).toContain("Nedarīt");
    expect(t).toContain("Atcelt pieprasījumu");
    expect(t).toContain("Pievienot ar roku izrakstītu");
    expect(t).toContain("Mēģināt vienu reizi");
    expect(t).toContain("Es risinu");
    const css = readFileSync("components/admin/waybill-ios/waybill-ios.module.css", "utf8");
    expect(css).toMatch(/\.duty ol \{\s*list-style: decimal outside/);
    expect(css).toMatch(/\.duty li \{\s*font-size: 15px/);
    expect(renderText(<WaybillIosHome {...base} duty={[{ ...d, ackBy: "Toms" }]} />)).toContain("Risina Toms");
    expect(renderText(<WaybillIosHome {...base} duty={[]} />)).not.toContain("Jārīkojas");
  });
});
