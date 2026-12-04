/**
 * Admin pārlūka cilnes virsraksti (metadata.title) - tīras funkcijas testiem.
 */

export const ADMIN_TITLE_BRAND_PRO = "PROVIN" as const;
export const ADMIN_TITLE_BRAND_IRISS = "IRISS" as const;

export function adminTitlePro(label: string): string {
  const t = label.trim();
  return t ? `${t} | ${ADMIN_TITLE_BRAND_PRO}` : ADMIN_TITLE_BRAND_PRO;
}

export function adminTitleIriss(label: string): string {
  const t = label.trim();
  return t ? `${t} | ${ADMIN_TITLE_BRAND_IRISS}` : ADMIN_TITLE_BRAND_IRISS;
}

/** Īss Stripe / manuāla pasūtījuma identifikators cilnei (bez sensītīvām vērtībām). */
export function adminOrderTabLabel(sessionId: string, vin?: string | null): string {
  const id = sessionId.trim();
  const v = (vin ?? "").trim().toUpperCase();
  if (v.length >= 4) return `…${v.slice(-4)}`;
  if (id.length >= 6) return `…${id.slice(-6)}`;
  return id || "Pasūtījums";
}

export function adminOrderDetailTitle(sessionId: string, vin?: string | null): string {
  return adminTitlePro(`Pasūtījums ${adminOrderTabLabel(sessionId, vin)}`);
}

export function adminIrissOrderDetailTitle(brandModel: string | null | undefined, orderId: string): string {
  const label = (brandModel ?? "").trim() || `Nr. ${orderId.slice(0, 8)}`;
  return adminTitleIriss(label.length > 48 ? `${label.slice(0, 45)}…` : label);
}

export function adminIrissPdDetailTitle(pdNumber: number): string {
  const n = Number.isFinite(pdNumber) ? Math.max(0, Math.floor(pdNumber)) : 0;
  const label = `PD-${String(n).padStart(4, "0")}`;
  return adminTitleIriss(`Piedāvājums ${label}`);
}

export function adminAutoparksV2CabinetTitle(plate: string | null | undefined, vin: string | null | undefined): string {
  const p = (plate ?? "").trim().toUpperCase();
  if (p) return adminTitleIriss(`Auto ${p}`);
  const v = (vin ?? "").trim().toUpperCase();
  if (v.length >= 4) return adminTitleIriss(`Auto …${v.slice(-4)}`);
  return adminTitleIriss("Auto kabinets");
}

export function adminListingPeekDetailTitle(vin: string | null | undefined, peekId: string): string {
  const v = (vin ?? "").trim().toUpperCase();
  if (v.length >= 4) return adminTitlePro(`Ātrā pārbaude …${v.slice(-4)}`);
  const id = peekId.trim();
  return adminTitlePro(id ? `Ātrā pārbaude ${id.slice(0, 8)}` : "Ātrā pārbaude");
}

export function adminIrissScanDetailTitle(brandModel: string, vin?: string | null): string {
  const name = (brandModel ?? "").trim() || "Radars";
  const v = (vin ?? "").trim().toUpperCase();
  if (v.length >= 4) return adminTitleIriss(`${name} …${v.slice(-4)}`);
  return adminTitleIriss(name);
}

/**
 * IRISS admin: atpakaļ uz tuvāko «vecāku» maršrutu (saraksts vai sadaļas sakne).
 * Neaiztiek AdminMobileTopBar noklusējuma politiku - tikai loading skeleton un palīgs.
 */
export function irissAdminParentBackHref(pathname: string): string | null {
  const p = pathname.trim().replace(/\/+$/, "") || "/";
  if (p === "/admin/iriss") return null;
  if (!p.startsWith("/admin/iriss/")) return null;
  const rest = p.slice("/admin/iriss/".length);
  if (!rest) return null;
  const parts = rest.split("/").filter(Boolean);
  if (parts.length <= 1) return "/admin/iriss";
  return `/admin/iriss/${parts.slice(0, -1).join("/")}`;
}