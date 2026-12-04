/**
 * Admin operatora `window.confirm` teksti ar konkrētu objektu (LV).
 * Tikai formatēšana - bez UI un bez window izsaukumiem (testējams).
 */

export type IrissPdStatusConfirmAction = "decline" | "approve" | "reopen";

export function irissPdStatusActionConfirm(action: IrissPdStatusConfirmAction, pdLabel: string): string {
  const label = pdLabel.trim() || "piedāvājumu";
  switch (action) {
    case "decline":
      return `Atzīmēt ${label} kā noraidītu?`;
    case "approve":
      return `Atzīmēt ${label} kā apstiprinātu? Tiks izveidots/rezervēts Pasūtījums.`;
    case "reopen":
      return `Atjaunot ${label}? Klients saitē atkal varēs apstiprināt vai noraidīt.`;
  }
}

/** Miskastes apstiprinājuma dialogs (IRISS pasūtījumu saraksts). */
export function irissPasutijumsTrashConfirmHeading(args: { brandModel: string; vin: string }): string {
  const car = args.brandModel.trim() || "pasūtījums";
  const vin = args.vin.trim().toUpperCase();
  const who = vin.length >= 11 ? `${car} (${vin})` : car;
  return `Pārvietot uz Miskasti: ${who}? To var atjaunot sadaļā Miskaste.`;
}

export function manualOrderDeleteConfirmLabel(args: { vin?: string | null; id: string }): string {
  const vin = args.vin?.trim().toUpperCase() ?? "";
  if (vin.length >= 11) return vin;
  const id = args.id.trim();
  return id.length > 12 ? `pasūtījums ${id.slice(0, 8)}…` : `pasūtījums ${id}`;
}

export function manualOrderDeleteConfirm(label: string): string {
  const who = label.trim() || "pasūtījums";
  return `Dzēst manuālo pasūtījumu ${who}? Darbība nav atgriezeniska.`;
}