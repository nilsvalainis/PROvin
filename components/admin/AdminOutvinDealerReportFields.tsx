"use client";

import { useRef, useState } from "react";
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
};

export function AdminOutvinDealerReportFields({
  report,
  onChange,
  readOnly,
  disabled,
  pdfIncludeEquipment = true,
  onPdfIncludeEquipmentChange,
  onClearEquipment,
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

      <div className="mb-1 mt-3 flex items-center justify-between gap-2 first:mt-1">
        <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
          Komplektācija
        </p>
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
      {displayEquip.length === 0 && readOnly ? (
        <p className="text-[11px] text-slate-400">-</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200/90">
          <table className="w-full min-w-[240px] border-collapse text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
                <th className="px-1.5 py-0.5">Kods</th>
                <th className="px-1.5 py-0.5">Apraksts</th>
                <th className="w-8 px-1.5 py-0.5">PDF</th>
              </tr>
            </thead>
            <tbody>
              {displayEquip.map((line, i) => (
                <tr
                  key={i}
                  className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.arEquipment, line) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                >
                  <td className="px-1.5 py-0.5 align-top">
                    {readOnly ? (
                      <span className="text-[var(--color-provin-muted)]">{line.code.trim() || "-"}</span>
                    ) : (
                      <input
                        type="text"
                        className={inp}
                        value={line.code}
                        disabled={disabled}
                        onChange={(e) => setEquipRow(i, { code: e.target.value })}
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
                        aria-label={`Komplektācijas apraksts ${i + 1}`}
                      />
                    )}
                  </td>
                  <td className="px-1.5 py-0.5 align-middle">
                    <AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.arEquipment} row={line} label={`Komplektācijas rinda ${i + 1}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!readOnly && !disabled ? (
        <button
          type="button"
          className="mt-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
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
