import { afterEach, describe, expect, it, vi } from "vitest";
import { BLOCK_AUDITS_CTA_ID, BLOCK_SIGN_OFF_ID } from "@/lib/messages/shared-blocks";
import { publicAuditsPlanCtaUrl } from "@/lib/public-audits-cta-url";
import { blockBodyText, enrichVarsWithSharedBlocks } from "@/lib/messages/shared-block-vars";
import { previewMessage, resolveMessageSync } from "@/lib/messages/resolve-message";
import { buildReportReadyEmailVars } from "@/lib/messages/template-vars";
import type { MessageTemplatesDoc } from "@/lib/messages/types";

describe("shared block propagation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("overrides paraksts in report-ready template even when template has its own override", () => {
    const doc: MessageTemplatesDoc = {
      version: 1,
      overrides: {
        [BLOCK_SIGN_OFF_ID]: {
          body: "Jauns paraksts no bloka\nPROVIN TEST",
          updatedAt: "2026-01-01T00:00:00.000Z",
          updatedBy: "test",
        },
        "email.report_ready.audits": {
          body: [
            "Labdien!",
            "",
            "Pielikums: {{pielikumi}}",
            "",
            "{{paraksts}}",
          ].join("\n"),
          updatedAt: "2026-01-01T00:00:00.000Z",
          updatedBy: "test",
        },
      },
    };
    const vars = buildReportReadyEmailVars({
      kind: "audits",
      vin: "",
      attachmentLines: [],
      includeGoogleReview: false,
    });
    const msg = resolveMessageSync("email.report_ready.audits", vars, { doc });
    expect(msg?.text).toContain("Jauns paraksts no bloka");
    expect(msg?.text).toContain("PROVIN TEST");
  });

  it("previewMessage uses doc overrides for shared blocks", () => {
    const doc: MessageTemplatesDoc = {
      version: 1,
      overrides: {
        [BLOCK_SIGN_OFF_ID]: {
          body: "Sveiciens,\nPROVIN",
          updatedAt: "2026-01-01T00:00:00.000Z",
          updatedBy: "test",
        },
      },
    };
    const enriched = enrichVarsWithSharedBlocks({ komentars: "x" }, doc);
    expect(enriched.paraksts).toBe("Sveiciens,\nPROVIN");
    const peek = previewMessage("email.listing_peek", { komentars: "Test" }, doc);
    expect(peek?.text).toContain("Sveiciens,\nPROVIN");
  });

  it("audits_cta block resolves canonical URL at render time", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.provin.lv");
    const cta = publicAuditsPlanCtaUrl();
    const doc: MessageTemplatesDoc = { version: 1, overrides: {} };
    const vars = enrichVarsWithSharedBlocks({}, doc);
    expect(vars.audits_cta).toContain(`Pasūtīt: ${cta}`);
    const peek = previewMessage("email.dealer.no_data", { summa: "1,00 €", vin: "" }, doc);
    expect(peek?.text).toContain(cta);
    expect(blockBodyText(BLOCK_AUDITS_CTA_ID, doc)).toContain(cta);
  });

  it("keeps google_atsauksme empty when caller explicitly disables it", () => {
    const doc: MessageTemplatesDoc = { version: 1, overrides: {} };
    const vars = enrichVarsWithSharedBlocks({ google_atsauksme: "" }, doc);
    expect(vars.google_atsauksme).toBe("");
  });
});
