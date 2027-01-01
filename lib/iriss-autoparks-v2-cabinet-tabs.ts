/**
 * Autoparks v2 kabineta cilnes (j63 / m03): CSDD reģistrs ir sava cilne, ne Pamatdatu karte.
 * `?t=` maršruts: pamatdati | cela | csdd | iegade | serviss | izdevumi | cenu_lapa | majaslapa | vesture.
 * «Ceļā» (Nils 27.10): Loģistikas posms - tikai, ja auto ir aktīvs Loģistikas ieraksts un ir Loģistikas tiesība.
 */

import type { AutoparksV2Perms } from "@/lib/iriss-autoparks-v2-perms";

export type CabinetTab = "pamatdati" | "cela" | "csdd" | "iegade" | "serviss" | "izdevumi" | "cenu_lapa" | "majaslapa" | "vesture";
export type CabinetMainTab = Exclude<CabinetTab, "vesture">;
/** Cilnes, kas nāk no `CABINET_PANES` (CSDD un Pamatdati ir iebūvētas). */
export type CabinetPaneKey = Exclude<CabinetMainTab, "pamatdati" | "csdd" | "cela">;

/** Cilnes: telefonā īsi (vietas dēļ), datorā pilni nosaukumi. */
export const CABINET_TAB_LABEL: Record<CabinetMainTab, { m: string; d: string }> = {
  pamatdati: { m: "Pamatdati", d: "Pamatdati" },
  cela: { m: "Ceļā", d: "Ceļā" },
  csdd: { m: "CSDD reģistrs", d: "CSDD reģistrs" },
  iegade: { m: "Dokumenti", d: "Dokumenti" },
  serviss: { m: "Serviss", d: "Serviss" },
  izdevumi: { m: "Izdevumi", d: "Citi izdevumi" },
  cenu_lapa: { m: "Cenu lapa", d: "Cenu lapa" },
  majaslapa: { m: "Mājaslapa", d: "Mājaslapa" },
};

export function allowedTabs(
  perms: AutoparksV2Perms,
  panes: Partial<Record<CabinetPaneKey, unknown>>,
  opts: { transit?: boolean } = {},
): CabinetMainTab[] {
  const out: CabinetMainTab[] = [];
  if (perms.pamatdati) out.push("pamatdati");
  if (opts.transit) out.push("cela");
  // Nils 27.10: CSDD reģistrs ir Pamatdatos (viena cilne); `?t=csdd` atver Pamatdatus.
  if (perms.iegade && panes.iegade) out.push("iegade");
  if (perms.serviss && panes.serviss) out.push("serviss");
  // Nils 27.10: «Izdevumi» (cenas) pagaidām paslēpti - vēlāk atsevišķa izmaksu sadaļa.
  if (perms.cenuLapa && panes.cenu_lapa) out.push("cenu_lapa");
  if (perms.pamatdati && panes.majaslapa) out.push("majaslapa");
  return out;
}

export function resolveCabinetTab(
  want: string | null | undefined,
  tabs: readonly CabinetMainTab[],
  vesture: boolean,
): CabinetTab {
  if (want === "vesture" && vesture) return "vesture";
  if (want === "csdd" && tabs.includes("pamatdati")) return "pamatdati";
  if (want && (tabs as readonly string[]).includes(want)) return want as CabinetTab;
  return tabs[0] ?? "pamatdati";
}
