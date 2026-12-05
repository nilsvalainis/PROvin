import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
}));

import { AdminDealerSendDialog, type DealerSendBridge } from "@/components/admin/AdminDealerSendDialog";
import { renderHtml } from "@/lib/test-render";

const bridge = {
  customerPhoneDigits: null,
  paidCents: 2499,
  prepareDealerPdf: async () => {
    throw new Error("nav jāsauc");
  },
  sendDealerReport: async () => ({ sentTo: "klients@example.com" }),
} as DealerSendBridge;

function dialog(purpose?: "pre_purchase" | "own_car") {
  return renderHtml(
    <AdminDealerSendDialog
      open
      onClose={() => undefined}
      sessionId="cs_test_1"
      vin="ZZ9999"
      b2b={false}
      customerEmail="klients@example.com"
      defaultSituation="ready"
      refundCents={null}
      pdfLang="lv"
      bridge={bridge}
      onSent={() => undefined}
      {...(purpose ? { reportPurpose: purpose } : {})}
    />,
  );
}

function offerChecked(html: string): boolean {
  const label = html.indexOf("Piedāvājums PROVIN AUDITS");
  if (label < 0) return false;
  const start = html.lastIndexOf("<input", label);
  return /\bchecked=/.test(html.slice(start, label));
}

describe("Sūtīšanas logs - AUDITS piedāvājums pēc mērķa", () => {
  it("pirms pirkuma ķeksis ieslēgts, savam auto slēpts, bez mērķa izslēgts", () => {
    const before = dialog("pre_purchase");
    const own = dialog("own_car");
    const unknown = dialog();
    expect(before).toContain("Piedāvājums PROVIN AUDITS");
    expect(offerChecked(before)).toBe(true);
    expect(own).not.toContain("Piedāvājums PROVIN AUDITS");
    expect(unknown).toContain("Piedāvājums PROVIN AUDITS");
    expect(offerChecked(unknown)).toBe(false);
    expect(before).not.toMatch(/pirkt\s*\/\s*nepirkt/);
  });
});
