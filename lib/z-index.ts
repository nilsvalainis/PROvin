/**
 * Admin / IRISS slāņu skala (docs/audits/z-index.md).
 * Skaitļi atbilst esošajām vērtībām, izņemot portāla izvēlni un global search (zem modāļa sliekšņa).
 */

export const Z_INDEX = {
  content: 0,
  /** Admin mobile tab bar / C kapsula (--am-z-tab). */
  tabBar: 30,
  /** Saraksta sheet scrim (AdminBodyPortal). */
  listScrim: 30,
  /** Apakšējā darbību josla (dators, pasūtījums). */
  chromeBar: 40,
  copilot: 45,
  /** Bottom sheet noklusējums (admin-motion). */
  sheet: 50,
  /** Inline dropdown / neliels dialogs. */
  dropdown: 50,
  drawerBackdrop: 55,
  drawer: 60,
  fab: 65,
  /** IRISS overflow/status izvēlne portālā (agrāk 200). */
  menuPortal: 70,
  listToast: 70,
  dockOverlay: 75,
  /** Globālā meklēšana (agrāk 130). */
  globalSearch: 79,
  /** Tipisks modālis / pilnekrāna dialogs. */
  modal: 80,
  /** Īslaicīgs flash / bg jobs / modāļa līmeņa toast. */
  toast: 90,
  modalMid: 95,
  modalNested: 100,
  modalSheet: 110,
  modalHigh: 120,
  modalHigher: 130,
  /** Pasūtījuma redaktora apakšējais apstiprinājums (starp modalHigher un modalTop). */
  editorModalMid: 138,
  modalTop: 140,
  editorDock: 195,
  /** Nesaglabāts / bloķējošs dialogs virs visiem modāļiem. */
  modalGuard: 200,
} as const;

export type ZIndexKey = keyof typeof Z_INDEX;

/** Tailwind arbitrary z-index klase. */
export function zIndexTw(value: number): string {
  return `z-[${value}]`;
}

export const Z_INDEX_TW = Object.fromEntries(
  Object.entries(Z_INDEX).map(([key, value]) => [key, zIndexTw(value)]),
) as Record<ZIndexKey, string>;

/** Vai `a` ir stingri virs `b` (augstāks slānis). */
export function isZIndexAbove(a: number, b: number): boolean {
  return a > b;
}

/** Portāla izvēlne un global search nedrīkst pārklāt standarta modāli. */
export function isMenuBelowModalLayer(menuZ: number, modalFloor: number = Z_INDEX.modal): boolean {
  return menuZ < modalFloor;
}

export function isGlobalSearchBelowModalLayer(searchZ: number, modalFloor: number = Z_INDEX.modal): boolean {
  return searchZ < modalFloor;
}

export function isModalGuardAboveModals(guardZ: number, maxModalZ: number = Z_INDEX.modalTop): boolean {
  return guardZ > maxModalZ;
}