"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Star } from "lucide-react";
import { AdminAutoGrowField, longValueSpanClass } from "@/components/admin/AdminAutoGrowField";
import type { OutvinDealerReport, OutvinEquipmentLine, OutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import {
  OUTVIN_VEHICLE_INFO_ROWS,
  emptyOutvinDealerReport,
  emptyOutvinEquipmentLine,
  outvinEquipmentLineHasData,
} from "@/lib/outvin-dealer-types";
import { AdminFieldResetButton } from "@/components/admin/AdminFieldResetButton";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { AdminPdfFieldToggle, PDF_ROW_OFF_CLASS, usePdfRowOnFn } from "@/components/admin/AdminPdfFieldToggle";
import { PDF_FIELD_ROWS } from "@/lib/pdf-field-toggles-apply";
import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import { SUBHEADING_LUCIDE } from "@/lib/admin-lucide-registry";
import { formatLvCount } from "@/lib/lv-plural";
import {
  dealerEquipmentHighlightedLines,
  dealerEquipmentRowKind,
  type DealerEquipmentRowKind,
  equipmentHighlightFor,
  equipmentHighlightKey,
  type EquipmentHighlightMap,
} from "@/lib/pdf-equipment-groups";

const EQUIPMENT_OPEN_KEY = "provin.admin.equipment.open";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

const subHead =
  "mb-1 mt-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-600 first:mt-1";

type Props = {
  report: OutvinDealerReport;
  onChange: (next: OutvinDealerReport) => void;
  readOnly?: boolean;
  disabled?: boolean;
  pdfIncludeEquipment?: boolean;
  onPdfIncludeEquipmentChange?: (next: boolean) => void;
  onClearEquipment?: () => void;
  /** 03.12: «Izcelt / Noņemt izcelšanu» (svarīgākais aprīkojums PDF) - admina izvēle pārraksta automātisko. */
  equipmentHighlights?: EquipmentHighlightMap;
  onEquipmentHighlightsChange?: (next: EquipmentHighlightMap) => void;
  /** Marka + modelis (kodu tabulai, kā PDF). */
  makeModel?: string;
  /** Testiem: sākuma stāvoklis (parasti sakļauts, atmiņā localStorage). */
  initialOpen?: boolean;
  initialExtraOpen?: boolean;
};

export function AdminOutvinDealerReportFields({
  report,
  onChange,
  readOnly,
  disabled,
  pdfIncludeEquipment = true,
  onPdfIncludeEquipmentChange,
  onClearEquipment,
  equipmentHighlights,
  onEquipmentHighlightsChange,
  initialOpen = false,
  initialExtraOpen = false,
  makeModel,
}: Props) {
  const patchVehicle = (key: keyof OutvinVehicleInfo, value: string) => {
    onChange({
      ...report,
      vehicleInfo: { ...report.vehicleInfo, [key]: value },
    });
  };

  const setEquipment = (next: OutvinEquipmentLine[]) => {
    onChange({ ...report, equipment: next });
  };

  const setEquipRow = (index: number, patch: Partial<OutvinEquipmentLine>) => {
    const rows = [...report.equipment];
    rows[index] = { ...rows[index]!, ...patch };
    setEquipment(rows.filter(outvinEquipmentLineHasData).length > 0 ? rows : []);
  };

  const addEquipRow = () => {
    setEquipment([...report.equipment, emptyOutvinEquipmentLine()]);
  };

  const rowPdfOn = usePdfRowOnFn();
  // Lauks, kurā šobrīd raksta, paliek savā grupā (tukšo režģī), līdz ievade tiek pabeigta - citādi tas pārlektu un zaudētu fokusu.
  const frozen = useRef<{ key: keyof OutvinVehicleInfo; wasFilled: boolean } | null>(null);
  const [, bump] = useState(0);
  const isFilled = (key: keyof OutvinVehicleInfo) =>
    frozen.current?.key === key ? frozen.current.wasFilled : report.vehicleInfo[key].trim().length > 0;
  const typeInto = (key: keyof OutvinVehicleInfo, v: string) => {
    if (frozen.current?.key !== key) frozen.current = { key, wasFilled: report.vehicleInfo[key].trim().length > 0 };
    patchVehicle(key, v);
  };
  const release = (key: keyof OutvinVehicleInfo) => {
    if (frozen.current?.key !== key) return;
    frozen.current = null;
    bump((n) => n + 1);
  };
  const filledRows = OUTVIN_VEHICLE_INFO_ROWS.filter(({ key }) => isFilled(key));
  const emptyRows = OUTVIN_VEHICLE_INFO_ROWS.filter(({ key }) => !isFilled(key));
  const displayEquip =
    report.equipment.length > 0 ? report.equipment : readOnly ? [] : [emptyOutvinEquipmentLine()];

  // 03.12: kuras rindas PDF «Svarīgākais aprīkojums» (tas pats aprēķins kā PDF; izslēgtās PDF rindas neskaita).
  const brandHint = makeModel?.trim() || report.vehicleInfo.model;
  const [focusRow, setFocusRow] = useState<number | null>(null);
  // Rindas veids pēc PDF klasifikācijas; rinda, kurā raksta, paliek savā vietā (citādi tā pārlēktu un zaudētu fokusu).
  const kindOf = (l: OutvinEquipmentLine, i: number): DealerEquipmentRowKind => {
    if (!outvinEquipmentLineHasData(l) || focusRow === i) return "normal";
    return dealerEquipmentRowKind(l, brandHint);
  };
  const kinds = displayEquip.map(kindOf);
  const highlightedRaw = dealerEquipmentHighlightedLines(
    displayEquip.map((l) => (rowPdfOn(PDF_FIELD_ROWS.arEquipment, l) ? l : { code: "", description: "" })),
    brandHint,
    equipmentHighlights,
  );
  // Negatīvās rindas nekad nav izceltas (arī ja vecajā melnrakstā ir «on»).
  const highlightedLines = new Set([...highlightedRaw].filter((i) => kinds[i] !== "negative"));
  const canHighlight = Boolean(onEquipmentHighlightsChange) && !readOnly && !disabled;
  const toggleHighlight = (line: OutvinEquipmentLine, index: number) => {
    if (!onEquipmentHighlightsChange) return;
    const key = equipmentHighlightKey(line.code, line.description);
    // Karte netiek iztukšota: «on» / «off» paliek kā admina izvēle (pārraksta automātisko).
    onEquipmentHighlightsChange({ ...(equipmentHighlights ?? {}), [key]: highlightedLines.has(index) ? "off" : "on" });
  };
  const equipCount = displayEquip.filter((l, i) => outvinEquipmentLineHasData(l) && kinds[i] === "normal").length;
  // Negatīvās + tehniskās rindas - sakļauts apakšbloks beigās (nekas nepazūd). Izcelta («on») tehniska rinda paliek sarakstā.
  const inExtra = (i: number) =>
    (kinds[i] === "negative" || kinds[i] === "tech") && !highlightedLines.has(i);
  const mainIdx = displayEquip.map((_, i) => i).filter((i) => !inExtra(i));
  const extraIdx = displayEquip.map((_, i) => i).filter((i) => inExtra(i));
  const [extraOpen, setExtraOpen] = useState(initialExtraOpen);
  // 04.12: visa «Komplektācija» tabula sakļaujama (arī datorā), pēc noklusējuma sakļauta; galvenē - skaits un izceltās pozīcijas.
  // Stāvoklis paliek atmiņā (localStorage, droši ar try/catch).
  const [open, setOpen] = useState(initialOpen);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(EQUIPMENT_OPEN_KEY) === "1") setOpen(true);
    } catch {
      /* privātais režīms - paliek sakļauts */
    }
  }, []);
  const toggleOpen = () =>
    setOpen((v) => {
      try {
        window.localStorage.setItem(EQUIPMENT_OPEN_KEY, v ? "0" : "1");
      } catch {
        /* nesaglabā */
      }
      return !v;
    });
  // Tukša komplektācija (rediģējams) - uzreiz atvērta, lai var pievienot rindas.
  const isOpen = open || (equipCount === 0 && !readOnly);
  const highlightedNames = [...highlightedLines]
    .sort((a, b) => a - b)
    .map((i) => displayEquip[i])
    .filter((l): l is OutvinEquipmentLine => Boolean(l))
    .map((l) => (l.description.trim() || l.code.trim()).replace(/\.\s+With\b.*$/i, "").slice(0, 60));

  const renderRow = (i: number) => {
    const line = displayEquip[i]!;
    const hasData = outvinEquipmentLineHasData(line);
    const on = highlightedLines.has(i);
    const manual = hasData ? equipmentHighlightFor(equipmentHighlights, line.code, line.description) : undefined;
    const starTitle = on
      ? manual === "on"
        ? "Noņemt izcelšanu"
        : "Izcelts automātiski - noņemt izcelšanu"
      : manual === "off"
        ? "Izcelt (izcelšana noņemta)"
        : "Izcelt";
    return (
    <tr
      key={i}
      className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.arEquipment, line) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
      data-highlighted={on ? "1" : undefined}
      data-row-kind={kinds[i] !== "normal" ? kinds[i] : undefined}
    >
      <td className="px-0.5 py-0 align-middle">
        {hasData && kinds[i] !== "negative" ? (
          <button
            type="button"
            className="mx-auto flex min-h-[44px] min-w-[44px] items-center justify-center !rounded-[7px] !border-0 bg-transparent !backdrop-blur-none text-slate-400 hover:bg-slate-100 disabled:cursor-default disabled:hover:bg-transparent md:h-7 md:min-h-0 md:w-7 md:min-w-0"
            aria-pressed={on}
            aria-label={`${starTitle}: ${line.description.trim() || line.code.trim()}`}
            title={starTitle}
            disabled={!canHighlight}
            onClick={() => toggleHighlight(line, i)}
            data-testid="equipment-highlight-toggle"
          >
            <Star
              className={`h-4 w-4 md:h-3.5 md:w-3.5 ${on ? "text-[#F5B301]" : "text-slate-300"}`}
              fill={on ? "currentColor" : "none"}
              strokeWidth={1.8}
              aria-hidden
            />
          </button>
        ) : null}
      </td>
      <td className="px-1.5 py-0.5 align-top max-md:hidden">
        {readOnly ? (
          <span className="text-[var(--color-provin-muted)]">{line.code.trim() || "-"}</span>
        ) : (
          <input
            type="text"
            className={inp}
            value={line.code}
            disabled={disabled}
            onChange={(e) => setEquipRow(i, { code: e.target.value })}
            onFocus={() => setFocusRow(i)}
            onBlur={() => setFocusRow(null)}
            aria-label={`Komplektācijas kods ${i + 1}`}
          />
        )}
      </td>
      <td className="px-1.5 py-0.5 align-top">
        {readOnly ? (
          <span className="text-[var(--color-provin-muted)]">{line.description.trim() || "-"}</span>
        ) : (
          <input
            type="text"
            className={inp}
            value={line.description}
            disabled={disabled}
            onChange={(e) => setEquipRow(i, { description: e.target.value })}
            onFocus={() => setFocusRow(i)}
            onBlur={() => setFocusRow(null)}
            aria-label={`Komplektācijas apraksts ${i + 1}`}
          />
        )}
      </td>
      <td className="px-1.5 py-0.5 align-middle">
        <AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.arEquipment} row={line} label={`Komplektācijas rinda ${i + 1}`} />
      </td>
    </tr>
    );
  };

  return (
    <div className="mt-3 border-t border-slate-200/80 pt-2">
      <p className={subHead}>
        <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
        Transporta informācija
      </p>
      {/* 03.12 (audits nr. 9, B): aizpildītie lauki augšā, tukšie kompakti 4 kolonnās (nosaukums laukā). PDF ķekšu nav:
          tukšs lauks PDF netiek drukāts, aizpildīts - drukājas. Garie teksti aizņem vairāk kolonnu un aug līdz pilnam saturam. */}
      <div className="@container">
        {filledRows.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 @md:grid-cols-3 @xl:grid-cols-4">
            {filledRows.map(({ key, labelLv }) => (
              <div key={key} className={`flex min-w-0 flex-col gap-0.5 ${longValueSpanClass(report.vehicleInfo[key], 4)}`}>
                <span className="text-[9px] font-medium text-[var(--color-provin-muted)]">{labelLv}</span>
                {readOnly ? (
                  <span className="text-[11px] text-[var(--color-provin-muted)]">{report.vehicleInfo[key].trim() || "-"}</span>
                ) : (
                  <AdminAutoGrowField
                    className={inp}
                    value={report.vehicleInfo[key]}
                    disabled={disabled}
                    onChange={(v) => typeInto(key, v)}
                    onBlur={() => release(key)}
                    aria-label={labelLv}
                  />
                )}
              </div>
            ))}
          </div>
        ) : null}
        {emptyRows.length > 0 ? (
          <div className={`grid grid-cols-2 gap-x-2 gap-y-1.5 @md:grid-cols-3 @xl:grid-cols-4 ${filledRows.length > 0 ? "mt-2" : ""}`}>
            {emptyRows.map(({ key, labelLv }) =>
              readOnly ? (
                <span key={key} className="text-[10px] text-slate-400">
                  {labelLv}: -
                </span>
              ) : (
                <div key={key} className="min-w-0">
                  <AdminAutoGrowField
                    className={inp}
                    value={report.vehicleInfo[key]}
                    disabled={disabled}
                    placeholder={labelLv}
                    onChange={(v) => typeInto(key, v)}
                    onBlur={() => release(key)}
                    aria-label={labelLv}
                  />
                </div>
              ),
            )}
          </div>
        ) : null}
      </div>

      <div className="mb-1 mt-3 flex items-start justify-between gap-2 first:mt-1">
        <button
          type="button"
          className="flex min-h-[44px] min-w-0 flex-1 flex-col items-start justify-center gap-0.5 !rounded-none !border-0 bg-transparent p-0 text-left !backdrop-blur-none md:min-h-[32px]"
          aria-expanded={isOpen}
          aria-controls="admin-dealer-equipment-table"
          onClick={toggleOpen}
          data-testid="equipment-toggle"
        >
          <span className="flex w-full items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">Komplektācija</span>
            <span className="truncate text-[11px] text-slate-500" data-testid="equipment-summary">
              · {formatLvCount(equipCount, "pozīcija", "pozīcijas")} · {highlightedLines.size} izceltas
            </span>
            <ChevronDown
              className={`ml-auto h-4 w-4 shrink-0 text-slate-500 transition-transform${isOpen ? " rotate-180" : ""}`}
              aria-hidden
            />
          </span>
          {!isOpen && highlightedNames.length > 0 ? (
            <span className="line-clamp-2 text-[11px] leading-snug text-slate-600" data-testid="equipment-highlight-list">
              <Star className="mr-1 inline h-3 w-3 -translate-y-px text-[#F5B301]" fill="currentColor" strokeWidth={1.8} aria-hidden />
              {highlightedNames.join(" · ")}
            </span>
          ) : null}
        </button>
        <span className="flex shrink-0 items-center gap-1.5">
          {onPdfIncludeEquipmentChange ? (
            <AdminPdfIncludeToggle
              id="auto-records-equipment-pdf"
              checked={pdfIncludeEquipment}
              onChange={onPdfIncludeEquipmentChange}
              label="Rādīt PDF"
            />
          ) : null}
          {!readOnly ? (
            <AdminFieldResetButton
              disabled={
                disabled ||
                !report.equipment.some(outvinEquipmentLineHasData)
              }
              title="Nodzēst komplektāciju"
              aria-label="Nodzēst komplektāciju"
              onClick={() => (onClearEquipment ? onClearEquipment() : setEquipment([]))}
            />
          ) : null}
        </span>
      </div>
      {!isOpen ? null : displayEquip.length === 0 && readOnly ? (
        <p className="text-[11px] text-slate-400">-</p>
      ) : (
        <div
          id="admin-dealer-equipment-table"
          className="overflow-x-auto rounded-lg border border-slate-200/90"
        >
          <table className="w-full min-w-[240px] border-collapse text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
                <th className="w-8 px-1 py-0.5" aria-label="Svarīgākais aprīkojums PDF" title="Svarīgākais aprīkojums PDF">
                  <Star className="mx-auto h-3 w-3" strokeWidth={2} aria-hidden />
                </th>
                <th className="w-28 px-1.5 py-0.5 max-md:hidden">Kods</th>
                <th className="px-1.5 py-0.5">Apraksts</th>
                <th className="w-8 px-1.5 py-0.5">PDF</th>
              </tr>
            </thead>
            <tbody>
              {mainIdx.map((i) => renderRow(i))}
            </tbody>
          </table>
        </div>
      )}
      {isOpen && extraIdx.length > 0 ? (
        <div className="mt-1" data-testid="equipment-extra">
          <button
            type="button"
            className="flex min-h-[44px] w-full items-center gap-2 !rounded-none !border-0 bg-transparent p-0 text-left !backdrop-blur-none md:min-h-0 md:py-1"
            aria-expanded={extraOpen}
            aria-controls="admin-dealer-equipment-extra"
            onClick={() => setExtraOpen((v) => !v)}
            data-testid="equipment-extra-toggle"
          >
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Nav aprīkots / tehniskie dati ({extraIdx.length})
            </span>
            <ChevronDown
              className={`ml-auto h-4 w-4 shrink-0 text-slate-500 transition-transform${extraOpen ? " rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {extraOpen ? (
            <div id="admin-dealer-equipment-extra" className="overflow-x-auto rounded-lg border border-slate-200/90">
              <table className="w-full min-w-[240px] border-collapse text-[11px]">
                <tbody>{extraIdx.map((i) => renderRow(i))}</tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
      {isOpen && !readOnly && !disabled ? (
        <button
          type="button"
          className={`mt-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50`}
          onClick={addEquipRow}
        >
          + Rinda
        </button>
      ) : null}
    </div>
  );
}

export function ensureOutvinDealerReport(r: OutvinDealerReport | undefined): OutvinDealerReport {
  return r ?? emptyOutvinDealerReport();
}
