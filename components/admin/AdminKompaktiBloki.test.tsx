import { describe, expect, it } from "vitest";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { AdminOneautoIngestBar } from "@/components/admin/AdminOneautoIngestBar";
import { AdminSourcePdfChecklist } from "@/components/admin/AdminSourcePdfChecklist";
import { AdminListingAnalysisPhotos } from "@/components/admin/AdminListingAnalysisPhotos";
import { emptyOneautoIngest } from "@/lib/oneauto-to-auto-records";
import { emptySourceBlockPhotoGroup } from "@/lib/source-block-photo-types";
import { renderHtml } from "@/lib/test-render";

const noop = () => undefined;

/** 03.12 (Nils, admin vietas audits): kopīgie avotu bloku elementi kompaktāki, funkcijas paliek. */
describe("kompakti avotu bloku elementi", () => {
  it("PDF apstiprinājumi: 3 īsi nosaukumi vienā režģī, pilnais PDF teksts title", () => {
    const html = renderHtml(<AdminSourcePdfChecklist idPrefix="t" value={undefined} onChange={noop} readOnly={false} />);
    expect(html).toContain("md:grid-cols-3");
    expect(html).toContain(">Negadījumi<");
    expect(html).toContain(">Nobraukuma info<");
    expect(html).toContain(">Nobraukuma līkne<");
    expect(html).toContain("PDF: Ieraksti par negadījumiem - nav");
    expect(html.match(/type="checkbox"/g)?.length).toBe(3);
  });

  it("Papildu AI konteksts: virsraksts un lauks vienā rindā, lauks kompakts, palielināms ar roku", () => {
    const html = renderHtml(<AdminAiContextRawField value="" onChange={noop} />);
    expect(html).toContain("md:flex-row");
    expect(html).toContain('rows="2"');
    expect(html).toContain("resize-y");
    expect(html).toContain("Papildu AI konteksts (nav PDF)");
  });

  it("OneAuto bloks: produkti 2 kolonnās, bez Image Search by VIN", () => {
    const html = renderHtml(
      <AdminOneautoIngestBar
        ingest={emptyOneautoIngest()}
        orderVin="JTHADAAD205Z00030"
        sessionId="s1"
        editable
        hasMappedData={false}
        onIngestChange={noop}
        onFetched={noop}
      />,
    );
    expect(html).toContain("md:grid-cols-2");
    expect(html).toContain("Ielādēt datus");
    expect(html).not.toContain("Image Search");
    expect(html).not.toContain("Ielādēt foto");
  });

  it("Foto (PDF): tukšs bloks - vilkšanas josla un pogas vienā rindā (nav atsevišķa liela laukuma)", () => {
    const html = renderHtml(
      <AdminListingAnalysisPhotos
        sessionId="s1"
        photoGroups={[]}
        disabled={false}
        onPhotoGroupsStructuralCommit={noop}
        apiBasePath="/api/admin/source-block-photo"
        maxPhotos={50}
        emptyGroup={emptySourceBlockPhotoGroup}
        sectionTitle="Fotogrāfijas (PDF)"
      />,
    );
    expect(html).toContain('data-photo-dropzone="inline"');
    expect(html).not.toContain('data-photo-dropzone="block"');
    expect(html).toContain("Pievienot grupu");
    expect(html).toContain("Atvērt no datora");
  });
});
