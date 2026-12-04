/**
 * Telefona pasūtījuma avoti (Nils 02.12, optimizācija 4): ielasītie augšā, «Nav ielasīts» sakļauti vienā rindā.
 * Avota statuss nāk no galvenes `data-source-status` (ok / warn / err / muted).
 */
export type MobileSourceStatus = "ok" | "warn" | "err" | "muted";

/** Saraksta elements ir «nav ielasīts», ja tajā ir tikai pelēki statusi (neviena ielasīta / daļēja / kļūdas). */
export function isEmptySourceItem(statuses: readonly string[]): boolean {
  if (!statuses.includes("muted")) return false;
  return !statuses.some((s) => s === "ok" || s === "warn" || s === "err");
}

export function countEmptySourceItems(items: readonly (readonly string[])[]): number {
  return items.filter(isEmptySourceItem).length;
}

export function emptySourcesToggleLabel(count: number): string {
  return `Nav ielasīts · ${count}`;
}
