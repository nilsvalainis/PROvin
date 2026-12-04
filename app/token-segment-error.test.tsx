import { describe, expect, it, vi } from "vitest";
import { renderHtml, renderText } from "@/lib/test-render";
import BusinessLinkError from "@/app/b/error";
import ClientSecureLinkError from "@/app/s/error";
import IrissOfferLinkError from "@/app/p/error";
import IrissCarShareLinkError from "@/app/a/error";
import { ClientReportLinkSegmentError } from "@/components/client-report-link/ClientReportLinkView";
import { IRISS_OFFER_PUBLIC_LABELS } from "@/lib/iriss-offer-client-link";
import { clientLinkCopy } from "@/lib/client-link-i18n";

const err = (digest?: string) => Object.assign(new Error("internal token"), { digest });

describe("token segmentu error lapas", () => {
  it("/b un /s: neitrālā PROVIN saite, reset, digest", () => {
    const reset = vi.fn();
    const lv = clientLinkCopy("lv");
    for (const Page of [BusinessLinkError, ClientSecureLinkError]) {
      const text = renderText(<Page error={err("b1")} reset={reset} />);
      expect(text).toContain(lv.invalidTitle);
      expect(text).toContain("Mēģināt vēlreiz");
      expect(text).toContain("b1");
      expect(text).not.toContain("internal");
    }
  });

  it("/p: IRISS neitrālā saite", () => {
    const text = renderText(<IrissOfferLinkError error={err("p1")} reset={vi.fn()} />);
    expect(text).toContain(IRISS_OFFER_PUBLIC_LABELS.unavailableTitle);
    expect(text).toContain("Mēģināt vēlreiz");
    expect(text).toContain("p1");
    expect(text).not.toContain("internal");
  });

  it("/a: IRISS car-share neitrālā saite", () => {
    const text = renderText(<IrissCarShareLinkError error={err("a1")} reset={vi.fn()} />);
    expect(text).toContain("Saite nav pieejama");
    expect(text).toContain("Mēģināt vēlreiz");
    expect(text).toContain("a1");
  });

  it("klienta atskaite: neitrālā karte valodā", () => {
    const enText = renderText(<ClientReportLinkSegmentError locale="en" error={err("r1")} reset={vi.fn()} />);
    expect(enText).toContain("This link is no longer valid");
    expect(enText).toContain("Try again");
    expect(enText).toContain("r1");
    const lvHtml = renderHtml(<ClientReportLinkSegmentError locale="lv" error={err()} reset={vi.fn()} />);
    expect(lvHtml).toContain("text-[#0066ff]");
    expect(lvHtml).not.toContain("internal");
  });
});