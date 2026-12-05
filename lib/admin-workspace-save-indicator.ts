export type WorkspaceAutosaveStatus = "idle" | "saving" | "saved" | "error";

/** Mobilais / desktop „saglabāts” stāvoklis tikai pēc apstiprināta servera PATCH. */
export function workspaceSaveIndicatorSaved(input: {
  autosaveStatus: WorkspaceAutosaveStatus;
  saveServerOk: boolean;
  saveBusy: boolean;
}): boolean {
  if (input.saveBusy) return false;
  if (input.autosaveStatus === "saving") return false;
  if (input.autosaveStatus === "error") return false;
  if (!input.saveServerOk) return false;
  return input.autosaveStatus === "saved";
}

export function workspaceAdminSaveButtonState(input: {
  saveBusy: boolean;
  autosaveStatus: WorkspaceAutosaveStatus;
  saveFlash: boolean;
  saveServerOk: boolean;
  orderDraftPersistenceEnabled: boolean;
}): "saving" | "error" | "saved" | "idle" {
  if (input.saveBusy || input.autosaveStatus === "saving") return "saving";
  if (input.autosaveStatus === "error") return "error";
  if (input.saveFlash && input.orderDraftPersistenceEnabled && !input.saveServerOk) return "error";
  if (input.autosaveStatus === "saved" && input.saveServerOk && input.saveFlash) return "saved";
  return "idle";
}