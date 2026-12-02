import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { AdminPdfFieldToggle, PdfFieldTogglesProvider } from "@/components/admin/AdminPdfFieldToggle";
import { AdminThecarapiRecords } from "@/components/admin/AdminThecarapiRecords";
import { renderHtml, renderText } from "@/lib/test-render";
import { buildThecarapiAdminRecords } from "@/lib/vin-scan/parse-thecarapi";

const noop = () => {};

describe("AdminPdfFieldToggle", () => {
  it("bez darba zonas providera ķeksi nerāda (konsultācijas, izsoļu arhīvs)", () => {
    expect(renderHtml(<AdminPdfFieldToggle k="csdd:color" label="Krāsa" />)).toBe("");
  });

  it("noklusējumā ieslēgts, izslēgtais - neatzīmēts; CheckCar specifikācija noklusējumā izslēgta", () => {
    const html = renderHtml(
      <PdfFieldTogglesProvider toggles={{ "csdd:vin": false }} setToggle={noop}>
        <AdminPdfFieldToggle k="csdd:color" label="Krāsa" />
        <AdminPdfFieldToggle k="csdd:vin" label="VIN" />
        <AdminPdfFieldToggle k="cc_vin:specs" label="Specifikācija" />
      </PdfFieldTogglesProvider>,
    );
    const boxes = html.match(/<input[^>]*>/g) ?? [];
    expect(boxes).toHaveLength(3);
    expect(boxes[0]).toContain('checked=""');
    expect(boxes[1]).not.toContain('checked=""');
    expect(boxes[2]).not.toContain('checked=""');
  });

  it("TheCarApi ierakstam darba zonā ir «Klienta PDF» panelis ar ķekšiem, arhīva skatā nav", () => {
    const [rec] = buildThecarapiAdminRecords({
      historyJson: null,
      detailJson: JSON.parse(
        readFileSync(path.join(process.cwd(), "lib/vin-scan/__fixtures__/thecarapi", "detail-auto1-full-anon.json"), "utf8"),
      ) as unknown,
    });
    const records = [rec!];
    expect(renderText(<AdminThecarapiRecords vin="WBA5R1C00LFH42875" records={records} />)).not.toContain("Klienta PDF");
    const html = renderHtml(
      <PdfFieldTogglesProvider toggles={{}} setToggle={noop}>
        <AdminThecarapiRecords vin="WBA5R1C00LFH42875" records={records} />
      </PdfFieldTogglesProvider>,
    );
    expect(html).toContain("Klienta PDF");
    expect(html).toContain(`data-pdf-field-key="cc_vin:tca#${rec!.site}:${rec!.id}"`);
  });
});
