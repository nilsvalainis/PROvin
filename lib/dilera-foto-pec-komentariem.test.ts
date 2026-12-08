import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { mergePdfVisibility } from "@/lib/pdf-visibility";

function payload(kind: "full" | "business" | "dealer"): ClientReportPayload {
  return {
    sessionId: "cs_test",
    vin: "WVWZZZ1JZXW000001",
    created: Date.now(),
    amountTotal: 7999,
    currency: "eur",
    paymentStatus: "paid",
    listingUrl: null,
    notes: null,
    csdd: "",
    ltab: "",
    tirgus: "",
    citi: "",
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    pdfReportKind: kind,
    autoRecordsBlock: {
      ...createDefaultSourceBlocks().auto_records,
      comments: "TESTA_DILERA_KOMENTARS",
      oilChangeIntervalNotes: "TESTA_INTERVALA_KOMENTARS",
      photoGroups: [{ id: "ar_phg_aabbccddeeff001122334455", title: "Foto", photos: [{ id: "ar_ph_aabbccddeeff001122334455" }] }],
      photos: [{ id: "ar_ph_aabbccddeeff001122334455" }],
    },
    pdfVisibility: mergePdfVisibility({ auto_records: true }),
  } as unknown as ClientReportPayload;
}

describe("dīlera foto pielikums pēc komentāriem", () => {
  for (const kind of ["full", "business", "dealer"] as const) {
    it(`${kind}: fotogrāfiju pielikums seko pēc visiem dīlera komentāriem`, () => {
      const doc = buildClientReportDocumentHtml({
        payload: payload(kind),
        portfolio: [],
        pdfInsights: [],
        dateFmt: new Intl.DateTimeFormat("lv-LV"),
        formatBytes: () => "0 B",
        autoRecordsPhotoDataUrls: new Map([["ar_ph_aabbccddeeff001122334455", "data:image/jpeg;base64,/9j/4AAQ"]]),
      });
      const photo = doc.indexOf("Fotogrāfiju pielikums");
      const comment = doc.lastIndexOf("TESTA_DILERA_KOMENTARS");
      expect(photo).toBeGreaterThan(-1);
      expect(comment).toBeGreaterThan(-1);
      expect(photo).toBeGreaterThan(comment);
      const interval = doc.lastIndexOf("TESTA_INTERVALA_KOMENTARS");
      if (interval > -1) expect(photo).toBeGreaterThan(interval);
    });
  }
});
