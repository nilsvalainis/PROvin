"use client";

import { Fragment, useCallback, useState } from "react";
import { Btn, Gh, Grp, IconBtn, Row } from "@/components/admin/ios/ui";
import { ChoiceField, TextField } from "@/components/admin/iriss-order/fields";
import o from "@/components/admin/iriss-order/order.module.css";

import {
  computeDzintarzemeTame,
  type DzintarzemeTameCommissionVariant,
} from "@/lib/dzintarzeme-tame-calculator";
import { formatTameEur, irissTameInputFromDraft, mergeIrissTameDraft, parseTameEuro } from "@/lib/iriss-tame-view";
import { defaultIrissTameCommissionSettings, formatIrissTamePercent, type IrissTameCommissionRates } from "@/lib/iriss-tame-commission";
import { irissTameBalanceAfterAdvance } from "@/lib/iriss-advance";
import {
  IRISS_GENERATED_DOCUMENT_HEADER,
  readGeneratedDocumentFromResponseHeader,
} from "@/lib/iriss-generated-documents";
import {
  type IrissDzintarzemeTameDraft,
  type IrissGeneratedDocument,
} from "@/lib/iriss-pasutijumi-types";

const DEFAULT_RATES = defaultIrissTameCommissionSettings();

type TameFixedKey = "tameTransportStr" | "tameChemicalStr" | "tamePolishingStr" | "tamePaintingStr" | "tameLeasingValuationStr";

/** Pastāvīgie pakalpojumi (atsevišķi lauki datos); forma rāda tikai aizpildītos vai pievienotos (makets 28.10). */
export const TAME_FIXED_SERVICES: ReadonlyArray<{ key: TameFixedKey; label: string }> = [
  { key: "tameTransportStr", label: "Transports" },
  { key: "tameChemicalStr", label: "Ķīmiskā tīrīšana" },
  { key: "tamePolishingStr", label: "Pulēšana" },
  { key: "tamePaintingStr", label: "Krāsošana" },
  { key: "tameLeasingValuationStr", label: "Vērtējums līzingam" },
];

/** Ātrās pogas citiem pakalpojumiem (saglabājas kā "Cits" rinda ar nosaukumu). */
export const TAME_EXTRA_PRESETS = ["Tehniskā apskate", "Riepas"] as const;

async function downloadPdfBlobFromResponse(res: Response, fallbackName: string): Promise<void> {
  const cd = res.headers.get("Content-Disposition");
  let name = fallbackName;
  if (cd) {
    const star = /filename\*=UTF-8''([^;\s]+)/i.exec(cd);
    const quoted = /filename="([^"]+)"/i.exec(cd);
    try {
      if (star?.[1]) name = decodeURIComponent(star[1]);
      else if (quoted?.[1]) name = quoted[1];
    } catch {
      /* keep fallback */
    }
  }
  const blob = await res.blob();
  if (blob.size < 32) throw new Error("empty_pdf");
  const objectUrl = URL.createObjectURL(blob);
  const safeName = /\.pdf$/i.test(name) ? name : `${name}.pdf`;
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = safeName;
  a.target = "_self";
  a.rel = "noopener";
  a.hidden = true;
  a.style.cssText = "display:none;position:fixed;left:-9999px;top:0;";
  document.body.appendChild(a);
  try {
    a.click();
  } catch {
    window.location.assign(objectUrl);
  }
  const mobileCoarse =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 767px) and (pointer: coarse)").matches;
  const revokeMs = mobileCoarse ? 120_000 : 12_000;
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(objectUrl);
  }, revokeMs);
}

export function DzintarzemeTameSection({
  orderId,
  draft,
  orderBrandModel,
  onDraftChange,
  onGeneratedDocument,
  advancePaidEur,
  financingPercent,
  rates = DEFAULT_RATES,
}: {
  orderId: string;
  draft: IrissDzintarzemeTameDraft;
  orderBrandModel: string;
  onDraftChange: (next: IrissDzintarzemeTameDraft) => void;
  onGeneratedDocument?: (doc: IrissGeneratedDocument, workspaceRevision?: number) => void;
  /** Pasūtījuma avanss (tas pats, ko PDF atskaita no gala summas). */
  advancePaidEur?: number;
  /** Klienta finansējuma % no pasūtījuma (tikai informācijai kopsavilkumā). */
  financingPercent?: number;
  /** Komisijas likmes no IRISS iestatījumiem (`useIrissTameRates`). */
  rates?: IrissTameCommissionRates;
}) {
  const d = mergeIrissTameDraft(draft);
  const set = useCallback((p: Partial<IrissDzintarzemeTameDraft>) => onDraftChange({ ...d, ...p }), [d, onDraftChange]);
  const [shownFixed, setShownFixed] = useState<Set<TameFixedKey>>(() => new Set());

  const displayBrand = d.tameBrandModel.trim() !== "" ? d.tameBrandModel : orderBrandModel;

  const extras = d.tameExtras;
  const variant = d.tameCommissionVariant as DzintarzemeTameCommissionVariant;
  const manualNet = parseTameEuro(d.tameCommissionManualEurStr);
  const atlikums = Math.round(parseTameEuro(d.tameAutoPriceStr) * (1 - Math.min(100, d.tameDepositPercent) / 100) * 100) / 100;

  const input = irissTameInputFromDraft(d, orderBrandModel);
  const manualPct = input.commissionManualPercent;
  const computed = computeDzintarzemeTame(input, rates);

  const buildPayload = () => ({
    ...input,
    // Tikai PDF galvenei (Nils 28.10 makets).
    year: (d.tameYearStr ?? "").trim(),
    mileageKm: (d.tameMileageStr ?? "").trim(),
  });

  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfErr, setPdfErr] = useState<string | null>(null);

  const onGeneratePdf = async () => {
    setPdfErr(null);
    setPdfBusy(true);
    try {
      const res = await fetch(`/api/admin/iriss-pasutijumi/${encodeURIComponent(orderId)}/dzintarzeme-tame`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/pdf" },
        body: JSON.stringify(buildPayload()),
      });
      if (!res.ok) {
        let msg = `Kļūda ${res.status}`;
        try {
          const j = (await res.json()) as { error?: string };
          if (typeof j.error === "string") msg = j.error;
        } catch {
          /* ignore */
        }
        throw new Error(msg);
      }
      const stored = readGeneratedDocumentFromResponseHeader(res.headers.get(IRISS_GENERATED_DOCUMENT_HEADER));
      if (stored) onGeneratedDocument?.(stored.doc, stored.workspaceRevision);
      await downloadPdfBlobFromResponse(res, "dzintarzeme-auto-tame.pdf");
    } catch (e) {
      setPdfErr(e instanceof Error ? e.message : "Neizdevās ģenerēt PDF.");
    } finally {
      setPdfBusy(false);
    }
  };

  const advanceEur = Math.max(0, advancePaidEur ?? 0);
  const balance = irissTameBalanceAfterAdvance(computed.galaSumma, advanceEur);
  const commissionHint =
    variant === "A"
      ? ""
      : variant === "B"
        ? `${formatTameEur(rates.variantBBaseNet)} + ${formatIrissTamePercent(rates.variantBLoanPercent)} % no ${formatTameEur(atlikums)} = ${formatTameEur(computed.commissionNet)}`
        : `${formatTameEur(manualNet)} + ${formatIrissTamePercent(manualPct)} % no ${formatTameEur(atlikums)} = ${formatTameEur(computed.commissionNet)}`;

  const fixedVisible = TAME_FIXED_SERVICES.filter((f) => shownFixed.has(f.key) || d[f.key].trim() !== "");
  const fixedHidden = TAME_FIXED_SERVICES.filter((f) => !fixedVisible.includes(f));
  const extraPresetsHidden = TAME_EXTRA_PRESETS.filter((label) => !extras.some((x) => x.label.trim() === label));

  const removeFixed = (key: TameFixedKey) => {
    setShownFixed((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
    set({ [key]: "" } as Partial<IrissDzintarzemeTameDraft>);
  };
  const setExtra = (id: string, patch: { label?: string; netStr?: string }) => set({ tameExtras: extras.map((x) => (x.id === id ? { ...x, ...patch } : x)) });

  return (
    <section aria-label="Izmaksu tāme">
      <Grp>
        <Row tt="Kopā klientam" end={<span className={o.sum}>{formatTameEur(computed.galaSumma)}</span>} />
        <Row tt="Automašīna" val={formatTameEur(computed.autoCena)} />
        <Row tt="Komisija" val={formatTameEur(computed.commissionNet)} />
        <Row tt="Pakalpojumi" val={formatTameEur(computed.servicesNetTotal)} />
        <Row tt="PVN 21 %" val={formatTameEur(computed.pvnKopa)} />
        {advanceEur > 0 ? <Row tt="Avanss" val={formatTameEur(-advanceEur)} /> : null}
        {financingPercent && financingPercent > 0 ? <Row tt="Līzings" val={`${financingPercent} %`} /> : null}
        <Row strong tt="Atlikums apmaksai" end={formatTameEur(balance)} />
      </Grp>
      {pdfErr ? (
        <p className={o.note} role="alert">
          {pdfErr}
        </p>
      ) : null}
      <div className={o.actions}>
        <Btn disabled={pdfBusy} onClick={() => void onGeneratePdf()}>
          {pdfBusy ? "Ģenerē…" : "Ģenerēt PDF"}
        </Btn>
      </div>

      <Gh>Auto</Gh>
      <Grp>
        <TextField label="Marka un modelis" value={displayBrand} onChange={(v) => set({ tameBrandModel: v })} />
        <TextField label="VIN" value={d.tameVin} autoCapitalize="characters" onChange={(v) => set({ tameVin: v })} />
        <TextField label="Gads" inputMode="numeric" value={d.tameYearStr ?? ""} onChange={(v) => set({ tameYearStr: v.replace(/[^\d]/g, "").slice(0, 4) })} />
        <TextField label="Nobraukums, km" inputMode="numeric" value={d.tameMileageStr ?? ""} onChange={(v) => set({ tameMileageStr: v.replace(/[^\d ]/g, "").slice(0, 9) })} />
        <TextField label="Automašīnas cena, €" inputMode="decimal" value={d.tameAutoPriceStr} onChange={(v) => set({ tameAutoPriceStr: v })} />
        <ChoiceField
          label="PVN režīms"
          options={[
            { value: "margin", label: "Peļņas daļas režīms", on: !d.tameApplyVatAuto },
            { value: "vat", label: "+ PVN 21 %", on: d.tameApplyVatAuto },
          ]}
          onPick={(opt) => set({ tameApplyVatAuto: opt.value === "vat" })}
        />
      </Grp>

      <Gh>Komisija</Gh>
      <Grp>
        <Row tt="Fiksēta" sb={formatTameEur(rates.variantANet)} ck={variant === "A"} onClick={() => set({ tameCommissionVariant: "A" })} />
        <Row
          tt="Procenti no atlikuma"
          sb={`${formatTameEur(rates.variantBBaseNet)} + ${formatIrissTamePercent(rates.variantBLoanPercent)} %`}
          ck={variant === "B"}
          onClick={() => set({ tameCommissionVariant: "B" })}
        />
        <Row tt="Ar roku" ck={variant === "C"} onClick={() => set({ tameCommissionVariant: "C" })} />
        {variant !== "A" ? (
          <TextField
            label="Priekšapmaksa, %"
            // Teksts ar ciparu tastatūru: `type="number"` pie "1,5" atdeva "" un lauks nodzēsās (Nils 28.10).
            inputMode="numeric"
            value={String(d.tameDepositPercent)}
            onChange={(v) => {
              const raw = v.replace(/[^\d]/g, "").slice(0, 3);
              set({ tameDepositPercent: raw === "" ? 0 : Math.min(100, Number.parseInt(raw, 10)) });
            }}
          />
        ) : null}
        {variant === "C" ? (
          <>
            <TextField label="Komisija, €" inputMode="decimal" value={d.tameCommissionManualEurStr} onChange={(v) => set({ tameCommissionManualEurStr: v })} />
            <TextField label="No atlikuma, %" inputMode="decimal" value={d.tameCommissionManualPercentStr} onChange={(v) => set({ tameCommissionManualPercentStr: v })} />
          </>
        ) : null}
      </Grp>
      {commissionHint ? <p className={o.note}>{commissionHint}</p> : null}

      <Gh>Pakalpojumi bez PVN</Gh>
      <Grp>
        {fixedVisible.map((f) => (
          <TextField
            key={f.key}
            label={`${f.label}, €`}
            inputMode="decimal"
            value={d[f.key]}
            onChange={(v) => set({ [f.key]: v } as Partial<IrissDzintarzemeTameDraft>)}
            end={<IconBtn icon="close" label={`Noņemt: ${f.label}`} onClick={() => removeFixed(f.key)} />}
          />
        ))}
        {extras.map((row) => (
          <Fragment key={row.id}>
            <TextField
              label="Pakalpojuma nosaukums"
              value={row.label}
              onChange={(v) => setExtra(row.id, { label: v })}
              end={<IconBtn icon="close" label={`Noņemt: ${row.label || "Pakalpojums"}`} onClick={() => set({ tameExtras: extras.filter((x) => x.id !== row.id) })} />}
            />
            <TextField label={`${row.label || "Pakalpojums"}, €`} inputMode="decimal" value={row.netStr} onChange={(v) => setExtra(row.id, { netStr: v })} />
          </Fragment>
        ))}
        <ChoiceField
          label="Pievienot"
          options={[...fixedHidden.map((f) => f.label), ...extraPresetsHidden, "Cits"].map((label) => ({ value: label, label: `+ ${label}`, on: false }))}
          onPick={(opt) => {
            const fixed = fixedHidden.find((f) => f.label === opt.value);
            if (fixed) setShownFixed((prev) => new Set(prev).add(fixed.key));
            else set({ tameExtras: [...extras, { id: crypto.randomUUID(), label: opt.value === "Cits" ? "" : opt.value, netStr: "" }] });
          }}
        />
      </Grp>
    </section>
  );
}
