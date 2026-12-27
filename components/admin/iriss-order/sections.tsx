"use client";

/**
 * IRISS pasūtījuma sadaļu lauki. Tie paši gan atvērtā pasūtījumā (apakšlapa / panelis), gan jaunā (ātrā forma).
 * Katrs lauks raksta to pašu ieraksta vērtību kā agrāk (docs/iriss-pasutijuma-forma/README.md).
 */

import type { ReactNode } from "react";
import { Gh, Grp, Row, SwitchRow } from "@/components/admin/ios/ui";
import { AreaField, ChoiceField, RangeField, TextField } from "./fields";
import o from "./order.module.css";
import { IrissFilterSourceLinks, IrissListingPlatformChipsRow } from "@/components/admin/IrissListingPlatformsSection";
import { emptyIrissAdvanceDraft, IRISS_ADVANCE_METHODS, IRISS_ADVANCE_QUICK_AMOUNTS, irissAdvancePaidToday, irissAdvanceWithQuickAmount, type IrissAdvanceDraft } from "@/lib/iriss-advance";
import { IRISS_CLIENT_FINANCING_PRESETS, irissClientFinancingEuroFromBudget, irissClientFinancingPatchFromPercent, irissEffectiveClientFinancingPercent } from "@/lib/iriss-client-financing";
import { irissClientNameInputValue, splitIrissClientNameInput } from "@/lib/iriss-client-name-input";
import { irissGoogleContactBadgeFromOrder } from "@/lib/iriss-google-contact-ui";
import { irissMergedInternalNotes } from "@/lib/iriss-order-completion";
import { irissOrderFilterPriceHint } from "@/lib/iriss-order-filter-hint";
import { irissOrderRangeErrorFor, irissOrderRangeView, type IrissOrderRangeField } from "@/lib/iriss-order-range-fields";
import { IRISS_SPEC_MULTI_OPTIONS, irissSpecMultiCustom, irissSpecMultiGroups, toggleIrissSpecMulti, type IrissSpecMultiKind } from "@/lib/iriss-order-spec-selects";
import { IRISS_EQUIPMENT_CHIPS, equipmentHas, seatsRange, seatsValue, toggleEquipment } from "@/lib/iriss-order-steps";
import { formatTameEur } from "@/lib/iriss-tame-view";
import { IRISS_DEAL_DETAIL_OPTIONS, type IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";

export type IrissOrderFormProps = {
  rec: IrissPasutijumsRecord;
  onPatch: <K extends keyof IrissPasutijumsRecord>(key: K, value: IrissPasutijumsRecord[K]) => void;
  onPatchRange: (field: IrissOrderRangeField, raw: string) => void;
  onPatchRecord: (patch: Partial<IrissPasutijumsRecord>) => void;
  phoneWarning: string | null;
  /** Trūkstošo lauku nosaukumi no kartītēm (`IrissOrderTile.missing`); jaunā pasūtījumā tukšs. */
  missing?: ReadonlySet<string>;
  googleContactsConfigured?: boolean;
  googleContactBusy?: boolean;
  onRetryGoogleContact?: () => void;
  onReadLink?: (url: string) => void;
  readingUrl?: string | null;
  readCountByUrl?: Record<string, string>;
};

type PairId = "budget" | "year" | "mileage" | "cc" | "kw";

function Range({ f, pair, label, name, missing, inputMode }: { f: IrissOrderFormProps; pair: PairId; label: string; name: string; missing?: string; inputMode?: "numeric" | "decimal" }) {
  const view = irissOrderRangeView(f.rec);
  return (
    <RangeField
      label={label}
      name={name}
      field={pair}
      inputMode={inputMode}
      from={view[`${pair}From`]}
      to={view[`${pair}To`]}
      onFrom={(v) => f.onPatchRange(`${pair}From`, v)}
      onTo={(v) => f.onPatchRange(`${pair}To`, v)}
      missing={Boolean(missing && f.missing?.has(missing))}
      error={irissOrderRangeErrorFor(f.rec, pair)}
    />
  );
}

const SPEC_KEY = { fuel: "engineType", gearbox: "transmission", body: "bodyType", drive: "driveType" } as const satisfies Record<IrissSpecMultiKind, keyof IrissPasutijumsRecord>;

function Spec({ f, kind, label }: { f: IrissOrderFormProps; kind: IrissSpecMultiKind; label: string }) {
  const value = f.rec[SPEC_KEY[kind]];
  const groups = irissSpecMultiGroups(kind, value);
  return (
    <ChoiceField
      label={label}
      field={kind}
      missing={f.missing?.has(label.toLocaleLowerCase("lv"))}
      custom={irissSpecMultiCustom(kind, value)}
      options={IRISS_SPEC_MULTI_OPTIONS[kind].map((x) => ({ value: x.group, label: x.label, on: groups.includes(x.group) }))}
      onPick={(opt) => f.onPatch(SPEC_KEY[kind], toggleIrissSpecMulti(kind, value, opt.value))}
    />
  );
}

/** Viena izvēle; pieskāriens izvēlētajai to noņem. */
function Single({ label, value, options, onChange, field }: { label: string; value: string; options: ReadonlyArray<readonly [string, string]>; onChange: (value: string) => void; field?: string }) {
  const known = options.some(([v]) => v === value);
  return (
    <ChoiceField
      label={label}
      field={field}
      custom={value.trim() && !known ? value : ""}
      options={options.map(([v, l]) => ({ value: v, label: l, on: v === value }))}
      onPick={(opt) => onChange(opt.on ? "" : opt.value)}
    />
  );
}

export function AutoFields(f: IrissOrderFormProps) {
  return (
    <Grp>
      <TextField label="Marka un modelis" field="brand" missing={f.missing?.has("marka")} value={f.rec.brandModel} onChange={(v) => f.onPatch("brandModel", v)} />
      <TextField label="Komplektācija" value={f.rec.modelExtension} onChange={(v) => f.onPatch("modelExtension", v)} />
      <Range f={f} pair="year" label="Gads" name="Gads" missing="gads" />
      <Range f={f} pair="mileage" label="Nobraukums, km" name="Nobraukums" missing="nobraukums" />
    </Grp>
  );
}

export function BudgetFields(f: IrissOrderFormProps) {
  const hint = irissOrderFilterPriceHint(f.rec);
  return (
    <>
      <Grp>
        <Range f={f} pair="budget" label="Cena, €" name="Cena" missing="budžets" inputMode="decimal" />
        <Single
          label="Budžetā iekļauts"
          value={f.rec.budgetIncludes ?? ""}
          options={[["all", "Viss ar piegādi"], ["car", "Tikai auto"]]}
          onChange={(v) => f.onPatch("budgetIncludes", v)}
        />
        <SwitchRow label="Ar PVN atskaitīšanu" checked={f.rec.dealVat21Required} onChange={(v) => f.onPatch("dealVat21Required", v)} />
      </Grp>
      {hint ? <p className={o.note}>{hint}</p> : null}
    </>
  );
}

/** Ātrajā formā pietiek ar trim izvēlēm, pārējais - «Vairāk tehnisko datu». */
export function TechFields({ part = "all", ...f }: IrissOrderFormProps & { part?: "all" | "main" | "rest" }) {
  const seats = seatsRange(f.rec.seatCount);
  return (
    <Grp>
      {part === "rest" ? null : (
        <>
          <Spec f={f} kind="fuel" label="Degviela" />
          <Spec f={f} kind="gearbox" label="Ātrumkārba" />
          <Spec f={f} kind="body" label="Virsbūve" />
        </>
      )}
      {part === "main" ? null : (
        <>
          <RangeField
            label="Sēdvietas"
            name="Sēdvietas"
            field="seats"
            missing={f.missing?.has("sēdvietas")}
            from={seats.from}
            to={seats.to}
            onFrom={(v) => f.onPatch("seatCount", seatsValue(v, seats.to))}
            onTo={(v) => f.onPatch("seatCount", seatsValue(seats.from, v))}
          />
          <Range f={f} pair="kw" label="Jauda, kW" name="Jauda" inputMode="decimal" />
          <Spec f={f} kind="drive" label="Piedziņa" />
          <Range f={f} pair="cc" label="Tilpums, cm³" name="Tilpums" />
          <TextField label="Durvis" inputMode="numeric" value={f.rec.doors ?? ""} onChange={(v) => f.onPatch("doors", v)} />
        </>
      )}
    </Grp>
  );
}

function Equipment({ label, value, onChange, field }: { label: string; value: string; onChange: (value: string) => void; field: string }) {
  return (
    <>
      <AreaField label={label} field={field} rows={2} value={value} onChange={onChange} />
      <ChoiceField
        label={`${label}: biežākās`}
        options={IRISS_EQUIPMENT_CHIPS.map((x) => ({ value: x, label: x, on: equipmentHas(value, x) }))}
        onPick={(opt) => onChange(toggleEquipment(value, opt.value))}
      />
    </>
  );
}

export function NeedsFields(f: IrissOrderFormProps) {
  return (
    <>
      <Grp>
        <Equipment label="Obligāti" field="required" value={f.rec.equipmentRequired} onChange={(v) => f.onPatch("equipmentRequired", v)} />
      </Grp>
      <Grp>
        <Equipment label="Vēlams" field="desired" value={f.rec.equipmentDesired} onChange={(v) => f.onPatch("equipmentDesired", v)} />
      </Grp>
      <Grp>
        <Single
          label="Stāvoklis"
          field="condition"
          value={f.rec.damageTolerance}
          options={[["Bez bojājumiem", "Bez bojājumiem"], ["Kosmētiski", "Kosmētiski"], ["Remontējams", "Remontējams"]]}
          onChange={(v) => f.onPatch("damageTolerance", v)}
        />
        <TextField label="Maks. remonts izsolēm, €" inputMode="numeric" value={f.rec.maxRepairCostEur ?? ""} onChange={(v) => f.onPatch("maxRepairCostEur", v)} />
        <Single label="Pārdevējs" value={f.rec.sellerType ?? ""} options={[["dealer", "Dīleri"], ["any", "Arī privāti"]]} onChange={(v) => f.onPatch("sellerType", v)} />
      </Grp>
      <Grp>
        <TextField label="Vēlamās krāsas" value={f.rec.preferredColors} onChange={(v) => f.onPatch("preferredColors", v)} />
        <TextField label="Nevēlamās krāsas" value={f.rec.nonPreferredColors} onChange={(v) => f.onPatch("nonPreferredColors", v)} />
        <TextField label="Salona apdare" value={f.rec.interiorFinish} onChange={(v) => f.onPatch("interiorFinish", v)} />
      </Grp>
    </>
  );
}

export function ClientFields({ quick = false, actions, ...f }: IrissOrderFormProps & { quick?: boolean; actions?: ReactNode }) {
  const badge = irissGoogleContactBadgeFromOrder(f.rec, f.googleContactsConfigured ?? false);
  const canRetry = Boolean(
    f.onRetryGoogleContact && f.googleContactsConfigured && (badge || f.rec.phone.trim() || f.rec.email.trim() || f.rec.clientFirstName.trim()),
  );
  return (
    <>
      <Grp>
        <TextField
          label="Vārds, uzvārds"
          field="name"
          autoComplete="name"
          missing={f.missing?.has("vārds")}
          value={irissClientNameInputValue(f.rec)}
          onChange={(v) => f.onPatchRecord(splitIrissClientNameInput(v))}
        />
        <TextField label="Tālrunis" field="phone" type="tel" inputMode="tel" autoComplete="tel" missing={f.missing?.has("tālrunis")} warning={f.phoneWarning} value={f.rec.phone} onChange={(v) => f.onPatch("phone", v)} />
        <TextField label="E-pasts" inputMode="email" autoComplete="email" value={f.rec.email} onChange={(v) => f.onPatch("email", v)} />
        <TextField label="Pasūtījuma datums" type="date" value={f.rec.orderDate} onChange={(v) => f.onPatch("orderDate", v)} />
      </Grp>
      {quick ? null : (
        <Grp>
          {actions}
          {badge ? <Row dot={badge.tone === "ok" ? "ok" : badge.tone === "err" ? "err" : "muted"} tt="Google kontakts" sb={badge.text} /> : null}
          {canRetry ? <Row act tt={f.googleContactBusy ? "Saglabā…" : badge ? "Saglabāt Google kontaktos vēlreiz" : "Saglabāt Google kontaktos"} disabled={f.googleContactBusy} onClick={f.onRetryGoogleContact} /> : null}
        </Grp>
      )}
    </>
  );
}

export function AdvanceFields({ onInvoicePdf, invoiceBusy, ...f }: IrissOrderFormProps & { onInvoicePdf?: () => void; invoiceBusy?: boolean }) {
  const a = f.rec.advance ?? emptyIrissAdvanceDraft();
  const set = (patch: Partial<IrissAdvanceDraft>) => f.onPatchRecord({ advance: { ...a, ...patch } });
  return (
    <>
      <Grp>
        <TextField label="Avanss, €" field="amount" inputMode="decimal" missing={f.missing?.has("avanss")} value={a.amount} onChange={(v) => set({ amount: v })} />
        <ChoiceField
          label="Ātrā summa"
          options={[
            ...IRISS_ADVANCE_QUICK_AMOUNTS.map((n) => ({ value: String(n), label: formatTameEur(n).replace(",00", ""), on: a.amount === String(n) })),
            { value: "", label: "Cita summa", on: false },
          ]}
          onPick={(opt) => (opt.value ? f.onPatchRecord({ advance: irissAdvanceWithQuickAmount(a, Number(opt.value)) }) : set({ amount: "" }))}
        />
        <TextField label="Saņemts" type="date" value={a.paidAt} onChange={(v) => set({ paidAt: v })} />
        <Row act tt="Samaksāts šodien" onClick={() => f.onPatchRecord({ advance: irissAdvancePaidToday(a) })} />
        <Single label="Apmaksas veids" value={a.method} options={IRISS_ADVANCE_METHODS.map((m) => [m.id, m.label] as const)} onChange={(v) => set({ method: v })} />
        <TextField label="Rēķina numurs" field="invoice" missing={f.missing?.has("rēķina numurs")} value={a.invoiceNo} onChange={(v) => set({ invoiceNo: v })} />
        {onInvoicePdf ? <Row act tt={invoiceBusy ? "PDF…" : "Rēķins PDF"} disabled={invoiceBusy} onClick={onInvoicePdf} /> : null}
      </Grp>
      <Gh>Finansējums</Gh>
      <FinancingFields {...f} />
    </>
  );
}

export function FinancingFields(f: IrissOrderFormProps) {
  const percent = irissEffectiveClientFinancingPercent(f.rec);
  const euro = irissClientFinancingEuroFromBudget(f.rec.totalBudget, percent);
  const preset = (IRISS_CLIENT_FINANCING_PRESETS as readonly number[]).includes(percent);
  const setPercent = (n: number) => f.onPatchRecord(irissClientFinancingPatchFromPercent(n));
  return (
    <Grp>
      <ChoiceField
        label={euro > 0 ? `Klienta finansējums, ${formatTameEur(euro).replace(",00", "")}` : "Klienta finansējums"}
        field="financing"
        options={IRISS_CLIENT_FINANCING_PRESETS.map((p) => ({ value: String(p), label: `${p} %`, on: percent === p }))}
        onPick={(opt) => setPercent(opt.on ? 0 : Number(opt.value))}
      />
      <TextField label="Cits finansējuma procents" inputMode="numeric" value={percent > 0 && !preset ? String(percent) : ""} onChange={(v) => setPercent(Number(v.replace(/[^\d]/g, "").slice(0, 3)) || 0)} />
      {IRISS_DEAL_DETAIL_OPTIONS.filter((x) => x.key !== "dealClientFinancing100" && x.key !== "dealClientFinancing20").map((x) => (
        <SwitchRow key={x.key} label={x.label} checked={Boolean(f.rec[x.key])} onChange={(v) => f.onPatch(x.key, v)} />
      ))}
    </Grp>
  );
}

export function NotesFields(f: IrissOrderFormProps) {
  return (
    <Grp>
      <AreaField label="Redzamas līgumā" field="notes" rows={3} value={f.rec.notes} onChange={(v) => f.onPatch("notes", v)} />
      {/* Aģentam + iekšējās ir viens lauks (Nils 28.10); abu vecie teksti saliek kopā. */}
      <AreaField label="Iekšējās, līgumā nav" rows={3} value={irissMergedInternalNotes(f.rec)} onChange={(v) => f.onPatchRecord({ agentNotes: v, internalNotes: "" })} />
    </Grp>
  );
}

export function LinksFields({ platforms = [], ...f }: IrissOrderFormProps & { platforms?: readonly string[] }) {
  return (
    <>
      <div className={o.links}>
        <IrissListingPlatformChipsRow rec={f.rec} />
        <IrissFilterSourceLinks rec={f.rec} onPatch={f.onPatchRecord} onReadLink={f.onReadLink} readingUrl={f.readingUrl} readCountByUrl={f.readCountByUrl} />
      </div>
      {platforms.length ? (
        <Grp>
          <Row tt="Atrasts platformās" sb={platforms.join(", ")} />
        </Grp>
      ) : null}
    </>
  );
}

