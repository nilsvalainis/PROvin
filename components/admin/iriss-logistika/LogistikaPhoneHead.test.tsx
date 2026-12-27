import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin/iriss/logistika" }));

import { LogistikaPhoneHead, LogistikaPhoneMenu } from "@/components/admin/iriss-logistika/LogistikaPhoneHead";
import { renderHtml, renderText } from "@/lib/test-render";

const noop = () => undefined;
const menu = { showLabels: true, onLabels: noop, duplex: false, onDuplex: noop, onPrint: noop, offerHref: "/admin/iriss/piedavajumi/jauns", autoparksHref: "/admin/iriss/autoparks-v2" };

describe("Loģistikas telefona galva", () => {
  it("viena čipu rinda ar skatiem un sadaļām, izvēlētais atzīmēts", () => {
    const chips = [{ id: "active", label: "Visi auto", count: 9, on: true, onClick: noop }, { id: "points", label: "Vietas", count: 2, on: false, onClick: noop }];
    const html = renderHtml(<LogistikaPhoneHead sub="9 aktīvi" query="" onQuery={noop} placeholder="VIN" chips={chips} onAdd={noop} {...menu} />);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    for (const label of ["Visi auto", "Vietas", 'aria-label="Nopirkts"', 'aria-label="Vairāk"']) expect(html, label).toContain(label);
  });

  it("«···»: kartes rīki un pārejas; bez tiesībām saišu nav", () => {
    const html = renderHtml(<LogistikaPhoneMenu {...menu} onPro={noop} />);
    const text = renderText(<LogistikaPhoneMenu {...menu} onPro={noop} />);
    for (const label of ["Nosaukumi kartē", "Drukāt abām pusēm", "Drukāt karti", "Jauns piedāvājums", "Autoparks", "Pāriet uz PRO"]) expect(text, label).toContain(label);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    const staff = renderText(<LogistikaPhoneMenu {...menu} offerHref="" autoparksHref="" />);
    for (const label of ["Jauns piedāvājums", "Autoparks", "PRO"]) expect(staff, label).not.toContain(label);
  });
});
