import { describe, it, expect } from "vitest";

/**
 * Drag and drop audits (docs/audits/drag-drop.md).
 * Katrs `it.todo` atbilst vienam parādam (DND-001 ..); informācijas/atbalsta punkti bez todo.
 */
export const DRAG_DROP_KNOWN_DEBT_COUNT = 14;

describe("drag-drop audit debt (docs/audits/drag-drop.md)", () => {
  it("reģistrē zināmo parādu skaitu dokumentācijai", () => {
    expect(DRAG_DROP_KNOWN_DEBT_COUNT).toBe(14);
  });

  it.todo("DND-001: IrissOfferImageSorter saglabā coverId pēc moveOfferImage, nevis pirmo indeksu");
  it.todo("DND-002: AdminListingAnalysisPhotos nebloķē lapas ritināšanu telefonā bez «Kārtot» režīma");
  it.todo("DND-003: PRO foto secība atgriežas vai brīdina, ja persistFullWorkspaceRef neizdodas");
  it.todo("DND-004: AdminDealerPhotos ļauj mainīt PDF galerijas secību");
  it.todo("DND-005: PdPhotoSorter saīsinātajā skatā var pārkārtot arī bildes aiz 12. pozīcijas");
  it.todo("DND-006: IrissOfferBlocksSheet papildu bloku secība ar tastatūru");
  it.todo("DND-007: AdminConsultationSlotPhotos dzēš no UI tikai pēc veiksmīga DELETE");
  it.todo("DND-008: AdminHistoryVendorPdfUpload apstrādā vairākus failus vai brīdina");
  it.todo("DND-009: PiedavajumsDetail foto PATCH ir secīgs vai apvienots pēc ātrām vilkšanām");
  it.todo("DND-010: PRO galerijas foto ir tastatūras/pogu alternatīva vilkšanai");
  it.todo("DND-011: OrderDetailWorkspace portfelis bloķē pārlūka faila atvēršanu ārpus zonas");
  it.todo("DND-012: MenuGrid rāda kļūdu, ja menu-layout PUT neizdodas");
  it.todo("DND-013: AdminConsultationSlotPhotos batch augšupielāde ar vienu structural commit");
  it.todo("DND-014: Foto drop zonas ziņo par neatbalstītiem failu tipiem");
});