/**
 * Programmatiskai navigācijai (router.push) pieslēdzas pie IrissUnsavedChangesGuard modāļa.
 * Ja nav aktīva aizsardzības reģistrācijas, izsaucējs veic navigāciju pats.
 */

export type IrissUnsavedNavBridge = {
  /** true = navigāciju pārtrauca (atvērsies esošais guard dialogs) */
  interceptNavigate: (href: string) => boolean;
};

let active: IrissUnsavedNavBridge | null = null;

export function registerIrissUnsavedNavBridge(bridge: IrissUnsavedNavBridge | null): void {
  active = bridge;
}

export function irissInterceptInternalNavigate(href: string): boolean {
  return active?.interceptNavigate(href) === true;
}

/** Saglabā (ja dirty) pirms navigācijas - bez jauna UI. */
export async function irissSaveBeforeNavigate(
  dirty: boolean,
  save: () => Promise<{ ok: boolean }>,
): Promise<boolean> {
  if (!dirty) return true;
  const result = await save();
  return result.ok;
}