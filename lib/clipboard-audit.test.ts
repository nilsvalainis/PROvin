/**
 * Starpliktuves audita parāds — katrs `it.todo` atbilst `docs/audits/clipboard.md` atradumam.
 * 2. fāzē: aizstāt ar uzvedības testiem (helperi, ne avota teksts).
 */
import { describe, it, expect } from "vitest";

/** Jāsaskan ar CLIP-xxx ierakstu skaitu `docs/audits/clipboard.md` (tikai parāda pozīcijas). */
export const CLIPBOARD_KNOWN_DEBT_COUNT = 26;

describe("clipboard audit known debt", () => {
  it("CLIPBOARD_KNOWN_DEBT_COUNT matches dokumenta atradumu skaitu", () => {
    const todos = [
      "CLIP-001",
      "CLIP-002",
      "CLIP-003",
      "CLIP-004",
      "CLIP-005",
      "CLIP-006",
      "CLIP-007",
      "CLIP-008",
      "CLIP-009",
      "CLIP-010",
      "CLIP-011",
      "CLIP-012",
      "CLIP-013",
      "CLIP-014",
      "CLIP-015",
      "CLIP-016",
      "CLIP-017",
      "CLIP-018",
      "CLIP-019",
      "CLIP-020",
      "CLIP-021",
      "CLIP-022",
      "CLIP-023",
      "CLIP-024",
      "CLIP-025",
      "CLIP-026",
    ];
    expect(todos.length).toBe(CLIPBOARD_KNOWN_DEBT_COUNT);
  });

  it.todo("CLIP-001 AdminClipboardButton nerāda kļūdu, ja kopēšana neizdodas");
  it.todo("CLIP-002 Liela daļa admin neizmanto copyTextToClipboard ar execCommand fallback");
  it.todo("CLIP-003 copyVinToClipboard klusē un bez apstiprinājuma");
  it.todo("CLIP-004 iriss pd-actions copyText bez execCommand fallback");
  it.todo("CLIP-005 IrissLogistikaCarPopup VIN klikšķis kopē klusi");
  it.todo("CLIP-006 IrissLogistikaCarPopup Kopēt visu bez atgriezeniskās saites");
  it.todo("CLIP-007 AdminUnpaidOrdersPanel copyLink klusē catch");
  it.todo("CLIP-008 IrissSaitesPanel copy noraidījums bez ziņas");
  it.todo("CLIP-009 PdClientMessages kopēt tekstu bez kļūdas UI");
  it.todo("CLIP-010 IrissOfferSourceSheet readText klusē permission kļūdu");
  it.todo("CLIP-011 Admin VIN lauki bez O/0/I/1 brīdinājuma pie ielīmēšanas");
  it.todo("CLIP-012 AdminDealerCheck numurzīme bez normalizePlateNumber");
  it.todo("CLIP-013 Portfolio onPaste ignorē ne-attēlu bez ziņas");
  it.todo("CLIP-014 Portfolio onPickFiles MIME vs onPaste tikai image");
  it.todo("CLIP-015 AdminOrderStickyActionRail kopēšanas neveiksme bez ziņas");
  it.todo("CLIP-016 AdminQuickEvalDetail AdminCopyVinButton klusa catch");
  it.todo("CLIP-017 iriss-autoparks VinCopy klusa catch");
  it.todo("CLIP-018 Iriss sludinājumu kartes kopēšana bez trim/kļūdas");
  it.todo("CLIP-019 IrissOffer saites kopēšana noraidījumā bez teksta");
  it.todo("CLIP-020 IrissPasutijumsEditor Promise.race 1500ms vs writeText");
  it.todo("CLIP-021 AdminAtraCopyButton timeout pirms Promise kārtas");
  it.todo("CLIP-022 Tokenu saišu fallback ekspozīcija ekrānā");
  it.todo("CLIP-023 IrissListingsLoginPanel iframe clipboard atļaujas");
  it.todo("CLIP-024 AdminInternalRichCommentEditor paste execCommand ceļš");
  it.todo("CLIP-025 AdminProvinTiptapEditor transformPastedHTML sanitizācija");
  it.todo("CLIP-026 AdminVinRegistrySourceBlock onPaste parseru ceļš");
});