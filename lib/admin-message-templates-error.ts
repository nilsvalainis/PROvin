/** ERR-028: validācijas/Redis detaļas tikai serverī, ne UI. */
export const ADMIN_MESSAGE_TEMPLATES_SAVE_FAIL = "Saglabāt neizdevās. Pārbaudi laukus un mēģini vēlreiz.";
export const ADMIN_MESSAGE_TEMPLATES_RESTORE_FAIL = "Atjaunošana neizdevās. Mēģini vēlreiz.";
export const ADMIN_MESSAGE_TEMPLATES_TEST_FAIL = "Tests neizdevās. Mēģini vēlreiz.";

export function adminMessageTemplatesApiError(which: "save" | "restore" | "test"): string {
  switch (which) {
    case "save":
      return ADMIN_MESSAGE_TEMPLATES_SAVE_FAIL;
    case "restore":
      return ADMIN_MESSAGE_TEMPLATES_RESTORE_FAIL;
    default:
      return ADMIN_MESSAGE_TEMPLATES_TEST_FAIL;
  }
}