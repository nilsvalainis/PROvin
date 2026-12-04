/**
 * Nakts / pēc-labojumu pārbaude: klienta PDF HTML (LV) visiem prod pasūtījumu melnrakstiem (tikai lasot, bez AI).
 * Palaiž `scripts/pdf-lint-prod.mjs` (iestata PDF_LINT_PROD_DATA un PDF_LINT_PROD_OUT); bez šiem mainīgajiem tests tiek izlaists.
 * Dati repo netiek glabāti.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mergeSourceBlocksWithDefaults, toPdfCarfaxBlock, toPdfLtabManualBlock, toPdfManualVendorBlocks } from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { lintClientReportPdfHtml } from "@/lib/client-report-pdf-lint";
import { lvResidueSparsePayload } from "@/lib/client-report-lv-residue.fixtures";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import { emptyCcVinBlock } from "@/lib/cc-vin-report";

const DATA = process.env.PDF_LINT_PROD_DATA;
const OUT = process.env.PDF_LINT_PROD_OUT;

type Rec = Record<string, unknown>;

function payloadFor(id: string, draft: Rec): ClientReportPayload | null {
  const ws = draft.workspace as Rec | undefined;
  if (!ws?.sourceBlocks) return null;
  const blocks = mergeSourceBlocksWithDefaults(ws.sourceBlocks);
  const base = lvResidueSparsePayload() as unknown as Rec;
  const vin = ((blocks.csdd as unknown as Rec).vin as string) || "WVWZZZ00000000000";
  return {
    ...base,
    sessionId: id,
    vin,
    csddForm: blocks.csdd,
    tirgusForm: blocks.tirgus,
    autoRecordsBlock: blocks.auto_records,
    oneautoBlock: blocks.oneauto,
    ccVinBlock: blocks.cc_vin ?? emptyCcVinBlock(),
    asvBlock: blocks.asv,
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
    carfaxBlock: toPdfCarfaxBlock(blocks.carfax),
    manualLtabBlock: toPdfLtabManualBlock(blocks.ltab, { csdd: blocks.csdd }),
    citiAvoti: blocks.citi_avoti,
    iriss: (ws.iriss as string) ?? "",
    apskatesPlāns: (ws.apskatesPlāns as string) ?? "",
    tehniskoRiskuAnalize: (ws.tehniskoRiskuAnalize as string) ?? "",
    cenasAtbilstiba: (ws.cenasAtbilstiba as string) ?? "",
    pdfVisibility: mergePdfVisibility({
      ...((ws.pdfVisibility as Rec) ?? {}),
      csddPdfWarnings: true,
      csddPdfRestrictions: true,
      csddPdfMeasurements: true,
      csddPdfTaAnalysis: true,
    } as never),
  } as unknown as ClientReportPayload;
}

describe.skipIf(!DATA || !OUT)("prod PDF lints (tikai lasot)", () => {
  it("visi melnraksti", () => {
    const raw = JSON.parse(readFileSync(DATA!, "utf8")) as { orderDrafts: Record<string, string> };
    const perOrder: { id: string; findings: { rule: string; text: string; where: string }[]; error?: string }[] = [];
    for (const [id, str] of Object.entries(raw.orderDrafts)) {
      let draft: Rec;
      try {
        draft = JSON.parse(str) as Rec;
      } catch {
        continue;
      }
      try {
        const payload = payloadFor(id, draft);
        if (!payload) continue;
        const html = buildClientReportDocumentHtml({
          payload,
          portfolio: [],
          pdfInsights: [],
          dateFmt: new Intl.DateTimeFormat("lv-LV", { dateStyle: "long" }),
          formatBytes: (n) => `${n} B`,
        });
        perOrder.push({ id: id.slice(0, 16), findings: lintClientReportPdfHtml(html, "lv").map((f) => ({ rule: f.rule, text: f.text.slice(0, 160), where: f.where.slice(0, 120) })) });
      } catch (e) {
        perOrder.push({ id: id.slice(0, 16), findings: [], error: String((e as Error).message).slice(0, 200) });
      }
    }
    writeFileSync(OUT!, JSON.stringify(perOrder));
    expect(perOrder.length).toBeGreaterThan(0);
  }, 900_000);
});
