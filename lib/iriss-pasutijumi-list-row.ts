import { formatIrissOrderPowerKwLabel } from "@/lib/engine-power-kw";
import { parseIrissPasutijumsListingLinks } from "@/lib/iriss-listing-link-lists";
import { deriveOfferValidUntil, isIrissOfferExpired } from "@/lib/iriss-offer-valid-until";
import { irissListRowStage } from "@/lib/iriss-order-stage";
import { isIrissRecordDeleted } from "@/lib/iriss-pasutijumi-audit-fields";
import {
  IRISS_DEAL_DETAIL_OPTIONS,
  isIrissPasutijumsSearchOn,
  type IrissOrderStage,
  type IrissPasutijumsListRow,
  type IrissPasutijumsRecord,
} from "@/lib/iriss-pasutijumi-types";

const DEAL_LIST_LABEL: Record<(typeof IRISS_DEAL_DETAIL_OPTIONS)[number]["key"], string> = {
  dealLeasingOrCredit: "Līzings",
  dealClientFinancing100: "Fin. 100%",
  dealClientFinancing20: "Fin. 20%",
  dealVat21Required: "PVN 21%",
  dealServiceStartDeposit: "Depozīts",
  dealEkki: "EKKI",
};

export function irissPasutijumsToListRow(rec: IrissPasutijumsRecord): IrissPasutijumsListRow {
  const latest = latestOfferValidity(rec);
  return {
    id: rec.id,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    pinnedAt: rec.pinnedAt,
    listStatus: rec.listStatus ?? "active",
    ...(rec.searchOverride ? { searchOverride: rec.searchOverride } : {}),
    deletedAt: rec.deletedAt?.trim() || undefined,
    clientFirstName: rec.clientFirstName.trim(),
    clientLastName: rec.clientLastName.trim(),
    orderDate: rec.orderDate.trim(),
    brandModel: rec.brandModel.trim() || "-",
    vin: rec.vin.trim(),
    totalBudget: rec.totalBudget.trim() || "-",
    phone: rec.phone.trim() || "-",
    productionYears: rec.productionYears.trim(),
    engineType: rec.engineType.trim(),
    transmission: rec.transmission.trim(),
    bodyType: rec.bodyType.trim(),
    driveType: rec.driveType.trim(),
    seatCount: rec.seatCount.trim(),
    maxMileage: rec.maxMileage.trim(),
    preferredColors: rec.preferredColors.trim(),
    nonPreferredColors: rec.nonPreferredColors.trim(),
    interiorFinish: rec.interiorFinish.trim(),
    dealLeasingOrCredit: Boolean(rec.dealLeasingOrCredit),
    dealClientFinancing100: Boolean(rec.dealClientFinancing100),
    dealClientFinancing20: Boolean(rec.dealClientFinancing20),
    dealVat21Required: Boolean(rec.dealVat21Required),
    dealServiceStartDeposit: Boolean(rec.dealServiceStartDeposit),
    dealEkki: Boolean(rec.dealEkki),
    equipmentRequired: rec.equipmentRequired.trim(),
    equipmentDesired: rec.equipmentDesired.trim(),
    notes: rec.notes.trim(),
    email: rec.email.trim(),
    powerKwLabel: formatIrissOrderPowerKwLabel(rec),
    ...parseIrissPasutijumsListingLinks(rec),
    latestOfferValidUntil: latest.validUntil,
    hasExpiredOffer: latest.expired,
    // P5: vienmēr virkne (arī tukša) - indeksa rindas bez šī lauka nozīmē vecu indeksu.
    dealWorkflowStatus: (rec.dealWorkflowStatus ?? "").trim(),
    advancePaidAt: (rec.advance?.paidAt ?? "").trim(),
  };
}

function latestOfferValidity(rec: IrissPasutijumsRecord): { validUntil: string; expired: boolean } {
  const offers = rec.offers ?? [];
  if (offers.length === 0) return { validUntil: "", expired: false };
  const last = offers[offers.length - 1]!;
  const validUntil = deriveOfferValidUntil(last);
  return { validUntil, expired: isIrissOfferExpired(last) };
}

/** Aizpildītie specifikācijas lauki sarakstam (bez markas — tā ir virsraksts). */
export function formatIrissListSpecSummary(row: IrissPasutijumsListRow): string {
  const parts: string[] = [];
  const push = (s: string) => {
    const t = s.trim();
    if (t) parts.push(t);
  };
  push(row.productionYears);
  push(row.engineType);
  push(row.transmission);
  push(row.bodyType);
  push(row.driveType);
  push(row.seatCount);
  push(row.maxMileage);
  push(row.preferredColors);
  if (row.nonPreferredColors.trim()) parts.push(`ne ${row.nonPreferredColors.trim()}`);
  push(row.interiorFinish);
  for (const opt of IRISS_DEAL_DETAIL_OPTIONS) {
    if (row[opt.key as keyof IrissPasutijumsListRow]) parts.push(DEAL_LIST_LABEL[opt.key]);
  }
  return parts.join(" · ");
}

/** Saraksta rinda: saglabātā etiķete vai atkārtots parsējums no pieejamajiem laukiem. */
export function irissListRowPowerKwLabel(row: Pick<IrissPasutijumsListRow, "engineType" | "equipmentRequired" | "brandModel"> & { powerKwLabel?: string }): string {
  const stored = (row.powerKwLabel ?? "").trim();
  if (stored) return stored;
  return formatIrissOrderPowerKwLabel(row);
}

export function formatIrissClientName(row: Pick<IrissPasutijumsListRow, "clientFirstName" | "clientLastName">): string {
  const name = [row.clientFirstName, row.clientLastName].map((s) => s.trim()).filter(Boolean).join(" ");
  return name || "-";
}

/** Īss datums sarakstam, piem. 22.04 */
export function formatIrissListDate(row: Pick<IrissPasutijumsListRow, "orderDate" | "createdAt">): string {
  const raw = (row.orderDate || row.createdAt || "").trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}.${iso[2]}`;
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    return `${dd}.${mm}`;
  }
  return raw.slice(0, 10) || "-";
}

export function irissPhoneTelHref(phone: string): string | null {
  const t = phone.trim();
  if (!t || t === "-" || t === "\u2014" || t === "\u2013") return null;
  const digits = t.replace(/\D/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("371")) return `tel:+${digits}`;
  if (digits.length === 8) return `tel:+371${digits}`;
  return `tel:+${digits}`;
}

export function irissListRowMatchesQuery(row: IrissPasutijumsListRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const name = formatIrissClientName(row);
  const hay = [
    name,
    row.brandModel,
    row.vin ?? "",
    row.phone,
    row.clientFirstName,
    row.clientLastName,
    formatIrissListSpecSummary(row),
    irissListRowPowerKwLabel(row),
    row.equipmentRequired ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

/** P5: skaitītāji pa posmiem (bez Miskastes - tās rindas padod atsevišķi). */
export function countIrissListStatuses(rows: readonly IrissPasutijumsListRow[]): Record<IrissOrderStage, number> {
  const counts: Record<IrissOrderStage, number> = { searching: 0, offered: 0, reserved: 0, transit: 0, sold: 0, inactive: 0 };
  for (const row of rows) {
    if (isIrissRecordDeleted(row)) continue;
    counts[irissListRowStage(row)] += 1;
  }
  return counts;
}

/**
 * Saraksta redzamība: Miskaste rāda tikai izdzēstos; «Meklē» - tikai faktiski meklējošos no visiem statusiem
 * (statusu čipus tad neievēro); citādi pēc posmu filtra.
 */
export function irissListRowVisible(
  row: Pick<IrissPasutijumsListRow, "listStatus" | "searchOverride" | "deletedAt" | "dealWorkflowStatus" | "stageSignals">,
  filter: Record<IrissOrderStage, boolean>,
  opts: { trashOn: boolean; searchOnOnly: boolean },
): boolean {
  const deleted = Boolean(row.deletedAt?.trim());
  if (opts.trashOn) return deleted;
  if (deleted) return false;
  if (opts.searchOnOnly) return isIrissPasutijumsSearchOn(row);
  return Boolean(filter[irissListRowStage(row)]);
}

/** Čipa «Meklē» skaits: pasūtījumi ar ieslēgtu meklēšanu (bez miskastes). */
export function countIrissListSearchOn(rows: readonly Pick<IrissPasutijumsListRow, "listStatus" | "searchOverride" | "deletedAt">[]): number {
  return rows.filter((r) => isIrissPasutijumsSearchOn(r)).length;
}
