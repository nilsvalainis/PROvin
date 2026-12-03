import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  AdminPdfFieldToggle,
  AdminPdfFieldValue,
  PdfFieldTogglesProvider,
} from "@/components/admin/AdminPdfFieldToggle";
import { CarfaxReportPanel } from "@/components/admin/AdminCarfaxSourceBlock";
import { emptyCarfaxReport } from "@/lib/carfax-report-parse";
import { pdfTcaRowKey } from "@/lib/pdf-field-toggles-apply";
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

  it("labojama vērtība: bez providera tikai teksts; labota - izcelta ar «atjaunot oriģinālu»", () => {
    expect(renderHtml(<AdminPdfFieldValue k="x" value="ORIG" label="L" />)).toBe("<span class=\"![color:inherit]\">ORIG</span>");
    const plain = renderHtml(
      <PdfFieldTogglesProvider toggles={{}} setToggle={noop} values={{}} setValue={noop}>
        <AdminPdfFieldValue k="x" value="ORIG" label="L" />
      </PdfFieldTogglesProvider>,
    );
    expect(plain).toContain("ORIG");
    expect(plain).not.toContain("data-pdf-field-value-reset");
    const edited = renderHtml(
      <PdfFieldTogglesProvider toggles={{}} setToggle={noop} values={{ x: "LABOTS" }} setValue={noop}>
        <AdminPdfFieldValue k="x" value="ORIG" label="L" />
      </PdfFieldTogglesProvider>,
    );
    expect(edited).toContain("LABOTS");
    expect(edited).toContain('data-pdf-field-value-reset="x"');
    expect(edited).toContain("Oriģināls: ORIG");
  });

  it("TheCarApi faktu vērtības un CARFAX ātrās pārbaudes rindas darba zonā ir labojamas un ar ķekšiem", () => {
    const [rec] = buildThecarapiAdminRecords({
      historyJson: null,
      detailJson: JSON.parse(
        readFileSync(path.join(process.cwd(), "lib/vin-scan/__fixtures__/thecarapi", "detail-auto1-full-anon.json"), "utf8"),
      ) as unknown,
    });
    const html = renderHtml(
      <PdfFieldTogglesProvider toggles={{}} setToggle={noop} values={{}} setValue={noop}>
        <AdminThecarapiRecords vin="WBA5R1C00LFH42875" records={[rec!]} />
      </PdfFieldTogglesProvider>,
    );
    expect(html).toContain(`data-pdf-field-value="${pdfTcaRowKey(rec!.site, rec!.id, "sale", "")}`.slice(0, -1));
    const report = {
      ...emptyCarfaxReport(),
      quickChecks: [{ title: "Accident", titleLv: "Negadījumi", textLv: "Nav", status: "ok" }],
    } as unknown as Parameters<typeof CarfaxReportPanel>[0]["report"];
    const cf = renderHtml(
      <PdfFieldTogglesProvider toggles={{}} setToggle={noop} values={{}} setValue={noop}>
        <CarfaxReportPanel report={report} />
      </PdfFieldTogglesProvider>,
    );
    expect(cf).toContain('data-pdf-field-key="carfax:report:quick|Accident"');
    expect(cf).toContain('data-pdf-field-value="carfax:report:quick|Accident"');
  });
});
