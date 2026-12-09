import { createElement } from "react";
import { describe, it, expect } from "vitest";

/**
 * Drag and drop audits (docs/audits/drag-drop.md).
 * Katrs `it.todo` atbilst vienam atlikušajam parādam; labotie 2. solī testēti atsevišķi.
 */
export const DRAG_DROP_KNOWN_DEBT_COUNT = 9;

describe("drag-drop audit debt (docs/audits/drag-drop.md)", () => {
  it("reģistrē zināmo parādu skaitu dokumentācijai", () => {
    expect(DRAG_DROP_KNOWN_DEBT_COUNT).toBe(9);
  });

  it("DND-001: IrissOfferImageSorter saglabā coverId pēc moveOfferImage", async () => {
    const { resolveOfferCoverId, moveOfferImage } = await import("@/lib/iriss-offer-image-sorter");
    type Img = { id: string };
    const imgs: Img[] = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const next = moveOfferImage(imgs, "c", "a");
    expect(resolveOfferCoverId(next, "b")).toBe("b");
  });

  it("DND-003: PRO foto secība atgriežas pie persist kļūmes", async () => {
    const { persistStructuralChangeWithRollback } = await import("@/lib/workspace-structural-photo-persist");
    let state = "old";
    const ok = await persistStructuralChangeWithRollback({
      persistenceEnabled: true,
      apply: () => {
        state = "new";
      },
      rollback: () => {
        state = "old";
      },
      persist: async () => false,
    });
    expect(ok).toBe(false);
    expect(state).toBe("old");
  });

  it("DND-006: papildu bloki ir ar keyboard-sortable aria", async () => {
    const { renderHtml } = await import("@/lib/test-render");
    const { IrissOfferBlocksList } = await import("@/components/admin/IrissOfferBlocksSheet");
    const { addIrissOfferBlock, defaultIrissOfferBlocks } = await import("@/lib/iriss-offer-blocks");
    const { emptyIrissOfferRecord } = await import("@/lib/iriss-pasutijumi-types");
    const offer = emptyIrissOfferRecord("o-audit", "2026-12-04T12:00:00.000Z");
    let blocks = defaultIrissOfferBlocks(offer);
    blocks = addIrissOfferBlock(blocks, "text");
    const html = renderHtml(
      createElement(IrissOfferBlocksList, { blocks, photoCount: 0, setBlocks: () => {} }),
    );
    expect(html).toContain('aria-roledescription="vilkšanas rokturis"');
  });

  it("DND-009: PD foto PATCH secība pa vienam ierakstam", async () => {
    const { enqueueIrissPdSave } = await import("@/lib/iriss-pd-save-queue");
    const seq: string[] = [];
    const p1 = enqueueIrissPdSave("audit-pd", async () => {
      await new Promise((r) => setTimeout(r, 20));
      seq.push("first");
      return true;
    });
    const p2 = enqueueIrissPdSave("audit-pd", async () => {
      seq.push("second");
      return true;
    });
    await Promise.all([p1, p2]);
    expect(seq).toEqual(["first", "second"]);
  });

  it("DND-011: workspace file drop guard novērš pārlūka noklusējumu iekšā", async () => {
    const { shouldBlockWorkspaceFileDrop } = await import("@/lib/workspace-window-file-drop-guard");
    const inner = {};
    const root = { contains: (n: unknown) => n === inner };
    expect(shouldBlockWorkspaceFileDrop(root, inner)).toBe(true);
  });

  it.todo("DND-002: AdminListingAnalysisPhotos nebloķē lapas ritināšanu telefonā bez «Kārtot» režīma · lēmums Claude/Nils");
  it.todo("DND-004: AdminDealerPhotos ļauj mainīt PDF galerijas secību · lēmums Claude/Nils");
  it.todo("DND-005: PdPhotoSorter saīsinātajā skatā var pārkārtot arī bildes aiz 12. pozīcijas · lēmums Claude/Nils");
  it.todo("DND-007: AdminConsultationSlotPhotos dzēš no UI tikai pēc veiksmīga DELETE · lēmums Claude/Nils");
  it.todo("DND-008: AdminHistoryVendorPdfUpload apstrādā vairākus failus vai brīdina · lēmums Claude/Nils");
  it.todo("DND-010: PRO galerijas foto ir tastatūras/pogu alternatīva vilkšanai · lēmums Claude/Nils");
  it.todo("DND-012: MenuGrid rāda kļūdu, ja menu-layout PUT neizdodas · lēmums Claude/Nils");
  it.todo("DND-013: AdminConsultationSlotPhotos batch augšupielāde ar vienu structural commit · lēmums Claude/Nils");
  it.todo("DND-014: Foto drop zonas ziņo par neatbalstītiem failu tipiem · lēmums Claude/Nils");
});