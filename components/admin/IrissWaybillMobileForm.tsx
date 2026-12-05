"use client";

import { Z_INDEX_TW } from "@/lib/z-index";
import { Car, Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { publishWaybillFormPlate, WAYBILL_SELECT_PLATE_EVENT } from "@/lib/iriss-waybill-live-plates";
import { AdminInfoTip } from "@/components/admin/AdminInfoTip";
import styles from "@/components/admin/IrissWaybillMobileForm.module.css";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { IrissWaybillSavePdfButton } from "@/components/admin/IrissWaybillSavePdfButton";
import { AdminMobileSheet } from "@/components/admin/mobile/AdminMobileChrome";
import { AdminBodyPortal } from "@/components/admin/AdminBodyPortal";
import { IRISS_DESKTOP_MEDIA } from "@/lib/iriss-mobile-menu";
import {
  NOTE_UNTRUSTED_MAX,
  WAYBILL_REPRESENTATIVE_MAX,
  WAYBILL_ROUTE_MAX,
  WAYBILL_VALID_MAX_HOURS,
  waybillRepresentativeChoices,
} from "@/lib/iriss-waybill-create";
import {
  WAYBILL_MOBILE_CURRENT_LIMIT,
  WAYBILL_MOBILE_HOUR_PRESETS,
  WAYBILL_TUKUMS_STREET,
  applyWaybillAutoChoice,
  waybillAutoForPlate,
  buildWaybillMobilePayload,
  firstFreeWaybillPlate,
  initialWaybillMobileForm,
  waybillMobileHours,
  waybillMobilePlate,
  waybillMobileRepresentative,
  waybillMobileRequestRows,
  waybillMobileTradeAct,
  waybillShowsManualFields,
  waybillShowsTradeList,
  type WaybillAutoChoice,
  type WaybillMobileCar,
  type WaybillMobileFormState,
  type WaybillMobilePayload,
  type WaybillMobileRequestRow,
} from "@/lib/iriss-waybill-mobile-form";
import {
  IRISS_DEALER_PLATES,
  displayDealerPlate,
  formatRigaDateTimeComma,
  waybillPlateChip,
  type WaybillPlateState,
} from "@/lib/iriss-waybill-plates";
import {
  isStaleWaybillRequest,
  waybillReplaceButtonText,
  WAYBILL_PLATE_STATUS_STALE_TEXT,
  type WaybillAivarsReply,
  type WaybillRequest,
} from "@/lib/iriss-waybill-requests";
import { dzintarzemeAcceptedCars, filterWaybillTradeCars, type WaybillTradeCar } from "@/lib/iriss-waybill-trade-cars";
import { csddModelHint } from "@/lib/iriss-waybill-csdd-model";

export type WaybillMobileDraft = { nonce: number; brandModel: string; vin: string; plate: string };

const TONE_CLASS = { wait: styles.wait, wip: styles.wip, ok: styles.ok, bad: styles.bad } as const;
const STEP_LABELS = ["Gaida", "Izveido", "Izdota"] as const;

/**
 * Pavadzīme telefonā v2 (makets ~/pz-mob-v2, Nils 23.10): numurs, auto, laiks.
 * Pieņemtam auto - tikai laiks un komersanta pārstāvis (bez maršruta); citam - tikai sākuma adrese.
 * Zemāk dzīvais statuss ar soļiem un "Kā tas strādā". Dators: tā pati Auto ievade IrissWaybillDesktopCreateForm.
 */
export function IrissWaybillMobileForm({
  plates,
  tradeCars,
  tradeCarsFromAutoparks = false,
  requests,
  replies,
  busy,
  error,
  draft,
  onSubmit,
  onRetry,
  onCancel,
  onReplace,
  plateSync,
  dismissedIds,
  onDismiss,
  onPickerOpen,
  onOpenArchive,
  plateInGauges = false,
  requirePlateChoice = false,
  layout = "stack",
}: {
  plates: WaybillPlateState[];
  /** null = vēl ielādē. */
  tradeCars: WaybillTradeCar[] | null;
  /** CSDD reģistrs vēl nav nolasīts - saraksts ir Autoparka aktīvie auto. */
  tradeCarsFromAutoparks?: boolean;
  requests: WaybillRequest[];
  replies: WaybillAivarsReply[];
  busy: boolean;
  error: string | null;
  draft: WaybillMobileDraft | null;
  onSubmit: (payload: WaybillMobilePayload) => Promise<boolean>;
  onRetry: (id: string) => void;
  onCancel?: (id: string) => void;
  /**
   * «Pārrakstīt» (numurs CSDD aizņemts): izsauc TIKAI pēc «Jā» logā. Nav padots (partneris) - pogas nav.
   * Serveris pārbauda vēlreiz (partneris 403, tikai saglabātais aktīvais numurs).
   */
  onReplace?: (id: string, waybillNo: string) => void;
  /** CSDD numura nolasījuma svaigums (vpn_down/stale -> brīdinājums pie «Pārrakstīt»). */
  plateSync?: ReadonlyArray<{ plate: string; state: string }>;
  /** "Dzēst" paslēptie (tikai šajā sarakstā; Arhīvs nemainās). */
  dismissedIds?: readonly string[];
  /** Izsauc TIKAI pēc pogas "Jā" apstiprinājuma logā. */
  onDismiss?: (id: string) => void;
  onPickerOpen?: () => void;
  /** "Visas pavadzīmes Arhīvā ›" (lapa pārslēdz skatu uz Arhīvu). */
  onOpenArchive?: () => void;
  /** Numuru izvēlas apļos virs formas (IrissWaybillGauges selectable) - formai sava «Numurs» rinda nav. */
  plateInGauges?: boolean;
  /** Numurs vienmēr jāizvēlas pašam - bez pirmā brīvā noklusējuma (Autoparka kartīte, Nils 27.10). */
  requirePlateChoice?: boolean;
  /** row = datora Pavadzīmju lapa (makets A): forma vienā horizontālā kartītē, statuss atsevišķā kartītē zem tās. */
  layout?: "stack" | "row";
}) {
  const [form, setForm] = useState<WaybillMobileFormState>(() => initialWaybillMobileForm(requirePlateChoice ? "" : IRISS_DEALER_PLATES[0]));
  const [localError, setLocalError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [otherRep, setOtherRep] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [askDismiss, setAskDismiss] = useState<WaybillMobileRequestRow | null>(null);
  const [askCancel, setAskCancel] = useState<WaybillMobileRequestRow | null>(null);
  const [askReplace, setAskReplace] = useState<WaybillMobileRequestRow | null>(null);
  const patch = (next: Partial<WaybillMobileFormState>) => setForm((prev) => ({ ...prev, ...next }));

  // Pirmais brīvais numurs, kamēr lietotājs nav izvēlējies pats.
  const firstFree = firstFreeWaybillPlate(plates, IRISS_DEALER_PLATES[0]);
  useEffect(() => {
    if (requirePlateChoice) return;
    setForm((prev) => (prev.plateTouched || prev.plate === firstFree ? prev : { ...prev, plate: firstFree }));
  }, [firstFree, requirePlateChoice]);

  // "Atkārtot" no arhīva: tas pats numurs un auto (pagarināšana ar to pašu formu).
  useEffect(() => {
    if (!draft) return;
    const known = tradeCars?.find((c) => Boolean(draft.vin) && c.vin === draft.vin);
    setForm((prev) => ({
      ...prev,
      plate: draft.plate || prev.plate,
      plateTouched: Boolean(draft.plate) || prev.plateTouched,
      car: draft.brandModel ? { id: known?.id ?? "", brandModel: draft.brandModel, vin: draft.vin, accepted: known?.accepted === true, owner: known?.owner } : prev.car,
      manual: false,
      autoChoice: draft.brandModel ? "list" : prev.autoChoice,
    }));
    // tradeCars apzināti nav atkarībās: melnrakstu piemēro vienreiz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const inFlight = requests.filter((r) => (r.status === "queued" || r.status === "in_progress") && !isStaleWaybillRequest(r)).length;
  // Dzīvais progress: kamēr kaut kas ir darbā, pulkstenis tikšķ biežāk (josla un teksti bez atjaunošanas).
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), inFlight ? 2_000 : 30_000);
    return () => window.clearInterval(t);
  }, [inFlight]);

  const shownPlate = waybillMobilePlate(form);

  // Apļi <-> forma: aplis izvēlas numuru, forma paziņo, kurš ir izvēlēts.
  useEffect(() => {
    const onSelect = (e: Event) => {
      const plate = (e as CustomEvent<string>).detail;
      if (typeof plate !== "string" || !plate) return;
      setForm((prev) => waybillAutoForPlate({ ...prev, plate, plateTouched: true, representative: "" }, plate));
      setOtherRep(false);
    };
    window.addEventListener(WAYBILL_SELECT_PLATE_EVENT, onSelect);
    return () => window.removeEventListener(WAYBILL_SELECT_PLATE_EVENT, onSelect);
  }, []);
  useEffect(() => {
    publishWaybillFormPlate(shownPlate);
  }, [shownPlate]);
  const hours = waybillMobileHours(form);
  const untilText = hours ? formatRigaDateTimeComma(new Date(nowMs + hours * 3_600_000).toISOString()) : "";
  const tradeAct = waybillMobileTradeAct(form);
  // B192-7 (Dzintarzeme Auto): auto izvēle rāda TIKAI šīs firmas tirdzniecībā pieņemtos auto, nekad ĪRISS auto.
  const isB192 = displayDealerPlate(shownPlate) === "B192-7";
  const dzaCars = useMemo(() => (tradeCars ? dzintarzemeAcceptedCars(tradeCars) : null), [tradeCars]);
  const pickerCars = isB192 ? dzaCars : tradeCars;
  // Tukšs stāvoklis: nav neviena Dzintarzemes auto sarakstā - uzreiz rāda paskaidrojumu + pogu, nevis tukšu izvēlni.
  const showManual = waybillShowsManualFields(form);
  const showList = waybillShowsTradeList(form);
  // Tukšs stāvoklis tikai pēc "No saraksta": nav neviena Dzintarzemes auto.
  const b192Empty = isB192 && showList && !form.car && dzaCars !== null && dzaCars.length === 0;
  const reps = waybillRepresentativeChoices({ owner: form.car?.owner, plate: shownPlate });
  const rep = waybillMobileRepresentative({ representative: form.representative, plate: shownPlate, car: form.car });
  const rows = useMemo(
    () =>
      waybillMobileRequestRows(requests, replies, WAYBILL_MOBILE_CURRENT_LIMIT, {
        nowMs,
        dismissed: dismissedIds,
        plates,
        canReplace: Boolean(onReplace),
        plateSync,
      }),
    [requests, replies, nowMs, dismissedIds, plates, onReplace, plateSync],
  );
  const working = rows.filter((r) => r.progress.step < 3 && r.tone !== "bad").length;
  const shownError = localError ?? error;

  async function send() {
    if (requirePlateChoice && (!form.plateTouched || !form.plate)) {
      setLocalError("Izvēlies numuru.");
      return;
    }
    if (tradeAct && otherRep && !form.representative.trim()) {
      setLocalError("Ieraksti komersanta pārstāvi.");
      return;
    }
    const built = buildWaybillMobilePayload(form);
    if (!built.ok) {
      setLocalError(built.error);
      return;
    }
    setLocalError(null);
    const ok = await onSubmit(built.payload);
    if (ok) setForm((prev) => ({ ...prev, comment: "" }));
  }

  function choosePath(choice: Exclude<WaybillAutoChoice, "none">) {
    setForm((prev) => applyWaybillAutoChoice(prev, choice));
    setOtherRep(false);
    setLocalError(null);
    if (choice === "list") {
      const empty = isB192 && dzaCars !== null && dzaCars.length === 0;
      if (!empty) {
        setPickerOpen(true);
        onPickerOpen?.();
      } else {
        setPickerOpen(false);
      }
    } else {
      setPickerOpen(false);
    }
  }

  function chooseCar(car: WaybillMobileCar | "manual") {
    if (car === "manual") setForm((prev) => applyWaybillAutoChoice(prev, "manual"));
    // Jauns auto: pārstāvis atkal pēc šī auto firmas (lietotājs var nomainīt).
    else setForm((prev) => ({ ...applyWaybillAutoChoice(prev, "list"), car, representative: "" }));
    setOtherRep(false);
    setPickerOpen(false);
    setLocalError(null);
  }

  return (
    <div className={`${styles.mf} ${layout === "row" ? styles.row : ""}`}>
      <form
        className={styles.card}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {layout === "row" ? <h2 className={styles.rowTitle}>Jauna pavadzīme</h2> : null}
        <div className={styles.group} style={plateInGauges ? { display: "none" } : undefined}>
          <span className={styles.label}>Numurs</span>
          <div className={styles.seg3}>
            {plates.map((row) => {
              const on = shownPlate === row.plate;
              return (
                <button
                  key={row.plate}
                  type="button"
                  aria-pressed={on}
                  className={`${styles.pick} ${styles.plateBtn} ${on ? styles.on : ""}`}
                  onClick={() => {
                    setForm((prev) => waybillAutoForPlate({ ...prev, plate: row.plate, plateTouched: true, representative: "" }, row.plate));
                    setOtherRep(false);
                  }}
                >
                  {row.plate}
                  {(() => {
                    const chip = waybillPlateChip(row);
                    return (
                      <small className={chip.tone === "free" ? styles.free : chip.tone === "loading" ? styles.loading : styles.busy}>
                        {chip.label}
                      </small>
                    );
                  })()}
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span className={styles.label}>Auto</span>
            {isB192 ? <span className={styles.ownerTag}>Dzintarzeme Auto</span> : null}
          </div>
          <IrissWaybillAutoEntry
            choice={form.autoChoice}
            car={form.car}
            manualBrandModel={form.manualBrandModel}
            isB192={isB192}
            b192Empty={b192Empty}
            showManual={showManual}
            showList={showList}
            onChoose={choosePath}
            onOpenList={() => {
              setPickerOpen(true);
              onPickerOpen?.();
            }}
            onClearCar={() => patch({ car: null })}
            onManualBrandModel={(value) => patch({ manualBrandModel: value })}
          />
        </div>

        {tradeAct ? (
          <div className={styles.group}>
            <span className={styles.label}>Komersanta pārstāvis</span>
            <div className={styles.seg2}>
              {reps.map((name) => {
                const on = !otherRep && rep === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    className={`${styles.pick} ${on ? styles.on : ""}`}
                    onClick={() => {
                      setOtherRep(false);
                      patch({ representative: name });
                    }}
                  >
                    {name}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={otherRep}
                className={`${styles.pick} ${otherRep ? styles.on : ""}`}
                onClick={() => {
                  setOtherRep(true);
                  patch({ representative: "" });
                }}
              >
                Cits
              </button>
            </div>
            {otherRep ? (
              <input
                className={`${styles.input} ${styles.sub}`}
                value={form.representative}
                onChange={(e) => patch({ representative: e.target.value.slice(0, WAYBILL_REPRESENTATIVE_MAX) })}
                maxLength={WAYBILL_REPRESENTATIVE_MAX}
                placeholder="Vārds, uzvārds"
                aria-label="Komersanta pārstāvis"
                autoComplete="off"
              />
            ) : null}
          </div>
        ) : (
          <div className={styles.group}>
            <span className={styles.label}>Sākuma adrese</span>
            <div className={styles.seg2}>
              {(["tukums", "other"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={form.from === p}
                  className={`${styles.pick} ${form.from === p ? styles.on : ""}`}
                  onClick={() => patch({ from: p })}
                >
                  {p === "tukums" ? "Tukums" : "Cita adrese"}
                </button>
              ))}
            </div>
            {form.from === "other" ? (
              <input
                className={`${styles.input} ${styles.sub}`}
                value={form.fromAddress}
                onChange={(e) => patch({ fromAddress: e.target.value.slice(0, WAYBILL_ROUTE_MAX) })}
                maxLength={WAYBILL_ROUTE_MAX}
                placeholder="Iela, mājas nr., pilsēta"
                aria-label="Sākuma adrese"
                autoComplete="off"
              />
            ) : (
              <p className={styles.addr}>
                <span className={styles.pin} aria-hidden>
                  <i />
                </span>
                <span>
                  <b>{WAYBILL_TUKUMS_STREET}</b>, Tukums
                </span>
              </p>
            )}
          </div>
        )}

        <div className={styles.group}>
          <span className={styles.label}>Laiks</span>
          <div className={styles.hours}>
            {WAYBILL_MOBILE_HOUR_PRESETS.map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={form.hoursPreset === h}
                className={`${styles.pick} ${form.hoursPreset === h ? styles.on : ""}`}
                onClick={() => patch({ hoursPreset: h })}
              >
                {h} h
              </button>
            ))}
            <button
              type="button"
              aria-pressed={form.hoursPreset === null}
              className={`${styles.pick} ${form.hoursPreset === null ? styles.on : ""}`}
              onClick={() => patch({ hoursPreset: null })}
            >
              Cits
            </button>
          </div>
          {form.hoursPreset === null ? (
            <input
              className={`${styles.input} ${styles.sub}`}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={`stundas, 1-${WAYBILL_VALID_MAX_HOURS}`}
              aria-label="Cits derīguma ilgums stundās"
              value={form.hoursOther}
              onChange={(e) => patch({ hoursOther: e.target.value.replace(/\D/g, "").slice(0, 4) })}
              autoFocus
            />
          ) : null}
          {hours && untilText ? (
            <p className={styles.until}>
              derīga līdz <b>{untilText}</b>
            </p>
          ) : null}
        </div>

        <div className={styles.group}>
          {/* 02.12 (11): paskaidrojums zem «i», nevis pastāvīgs teksts zem lauka. */}
          <div className={styles.labelRow}>
            <label className={styles.label} htmlFor="wb-mobile-comment">
              Komentārs <span className={styles.opt}>(nav obligāts)</span>
            </label>
            <AdminInfoTip label="Par komentāru" align="end">
              Tikai <b>piezīme Aivaram šai pavadzīmei</b> - viņš to neizpilda kā komandu un citi lietotāji to neredz.
              {tradeAct
                ? " Der, lai pateiktu, kur CSDD salīdzina numuru vai kādu auto rādīt, ja marka/modelis sarakstā nav skaidrs."
                : ""}
            </AdminInfoTip>
          </div>
          <input
            id="wb-mobile-comment"
            className={styles.input}
            value={form.comment}
            onChange={(e) => patch({ comment: e.target.value.slice(0, NOTE_UNTRUSTED_MAX) })}
            maxLength={NOTE_UNTRUSTED_MAX}
            placeholder="193 uz BMW 330"
            autoComplete="off"
          />
        </div>

        {shownError ? (
          <p className={styles.error} role="alert">
            {shownError}
          </p>
        ) : null}
        <button type="submit" className={styles.primary} disabled={busy}>
          Izveidot pavadzīmi
        </button>
      </form>

      <div className={styles.live}>
      <div className={styles.secTitle}>
        <span className="inline-flex items-center gap-2">
          {layout === "row" ? "Pie Aivara" : "CSDD pavadzīme"}
          <AdminInfoTip label="Par Aivaru">Aivars izveido tikai pavadzīmes</AdminInfoTip>
        </span>
        <span className={styles.count}>{working} darbā</span>
      </div>
      <div className={styles.list} aria-live="polite">
        {rows.length === 0 ? (
          <p className={styles.empty}>Vēl nav pieprasījumu.</p>
        ) : (
          rows.map((row) => (
            <WaybillLiveRow
              key={row.id}
              row={row}
              onRetry={onRetry}
              onCancel={onCancel ? setAskCancel : undefined}
              onDismiss={onDismiss ? setAskDismiss : undefined}
              onReplace={onReplace ? setAskReplace : undefined}
            />
          ))
        )}
      </div>
      {onOpenArchive ? (
        <button type="button" className={styles.archiveLink} onClick={onOpenArchive}>
          Visas pavadzīmes Arhīvā ›
        </button>
      ) : null}
      </div>

      <IrissWaybillHowItWorks plates={plates.map((p) => p.plate)} />

      {askCancel && onCancel ? (
        <WaybillCancelDialog
          title={askCancel.title}
          text={askCancel.cancelText}
          onYes={() => {
            const id = askCancel.id;
            setAskCancel(null);
            onCancel(id);
          }}
          onNo={() => setAskCancel(null)}
        />
      ) : null}

      {askReplace && onReplace && askReplace.replaceWaybillNo ? (
        <WaybillReplaceDialog
          title={askReplace.title}
          waybillNo={askReplace.replaceWaybillNo}
          staleWarning={askReplace.plateStatusStale}
          onYes={() => {
            const { id, replaceWaybillNo } = askReplace;
            setAskReplace(null);
            onReplace(id, replaceWaybillNo);
          }}
          onNo={() => setAskReplace(null)}
        />
      ) : null}

      {askDismiss && onDismiss ? (
        <WaybillDismissDialog
          title={askDismiss.title}
          onYes={() => {
            const id = askDismiss.id;
            setAskDismiss(null);
            onDismiss(id);
          }}
          onNo={() => setAskDismiss(null)}
        />
      ) : null}

      <IrissWaybillCarPickerPopup
        open={pickerOpen}
        cars={pickerCars}
        isB192={isB192}
        fromAutoparks={tradeCarsFromAutoparks}
        selected={form.manual ? "manual" : (form.car?.vin || form.car?.brandModel || "")}
        onChoose={chooseCar}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}

/**
 * "Atcelt" apstiprinājums (07.11: lietotnes logs, ne pārlūka window.confirm). Atceļ TIKAI poga "Jā, atcelt";
 * fons, Escape un "Nē" - nekas nenotiek. Serveris pārbauda vēlreiz (izdotu neatceļ).
 */
export function WaybillCancelDialog({
  title,
  text,
  onYes,
  onNo,
}: {
  title: string;
  text: string;
  onYes: () => void;
  onNo: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onNo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNo]);
  const backdropClose = useModalBackdropClose(onNo);
  return (
    <div className={`fixed inset-0 ${Z_INDEX_TW.drawer} flex items-center justify-center bg-[#0f172a66] p-4`} {...backdropClose}>
      <div
        className="w-full max-w-[360px] rounded-2xl border border-[var(--iriss-line)] bg-white p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-cancel-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="wb-cancel-title" className="m-0 text-[15px] font-semibold text-[var(--iriss-ink)] [overflow-wrap:anywhere]">
          Atcelt pieprasījumu{title ? ` - ${title}` : ""}?
        </h3>
        {text ? <p className="mt-2 text-[13px] leading-snug text-[#5e636e]">{text}</p> : null}
        <div className="mt-3.5 flex flex-col gap-2">
          <button
            type="button"
            className="min-h-11 rounded-[10px] bg-[var(--iriss-graphite)] text-[12.5px] font-semibold text-white"
            // Autoparkā `:where(.ap2) button { color: inherit }` pārraksta text-white (sk. "Numurs ir aizņemts" logu).
            style={{ color: "white" }}
            onClick={onYes}
          >
            Jā, atcelt
          </button>
          <button
            type="button"
            className="min-h-11 rounded-[10px] border border-[var(--iriss-line)] bg-white text-[12.5px] font-semibold text-[var(--iriss-ink)]"
            onClick={onNo}
          >
            Nē
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * «Pārrakstīt» apstiprinājums: «Pārtraukt» darbs TIKAI norādītajai pavadzīmei (nekad «Anulēt»), pēc tam jaunā.
 * Nosūta TIKAI poga «Jā, pārrakstīt»; fons, Escape un «Nē» - nekas nenotiek.
 */
export function WaybillReplaceDialog({
  title,
  waybillNo,
  staleWarning,
  onYes,
  onNo,
}: {
  title: string;
  waybillNo: string;
  staleWarning: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onNo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNo]);
  const backdropClose = useModalBackdropClose(onNo);
  return (
    <div className={`fixed inset-0 ${Z_INDEX_TW.drawer} flex items-center justify-center bg-[#0f172a66] p-4`} {...backdropClose}>
      <div
        className="w-full max-w-[360px] rounded-2xl border border-[var(--iriss-line)] bg-white p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-replace-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="wb-replace-title" className="m-0 text-[15px] font-semibold text-[var(--iriss-ink)] [overflow-wrap:anywhere]">
          {waybillReplaceButtonText(waybillNo)}{title ? ` - ${title}` : ""}?
        </h3>
        <p className="mt-2 text-[13px] leading-snug text-[#5e636e]">
          Vai tiešām pārtraukt {waybillNo} un izrakstīt jaunu? Vispirms CSDD «Pārtraukt» tikai {waybillNo}, pēc tam jaunā.
        </p>
        {staleWarning ? (
          <p className="mt-2 rounded-[10px] bg-[#FEF3C7] px-3 py-2 text-[12.5px] leading-snug text-[#92400e]" role="note">
            {WAYBILL_PLATE_STATUS_STALE_TEXT}
          </p>
        ) : null}
        <div className="mt-3.5 flex flex-col gap-2">
          <button
            type="button"
            className="min-h-11 rounded-[10px] bg-[var(--iriss-graphite)] text-[12.5px] font-semibold text-white"
            style={{ color: "white" }}
            onClick={onYes}
          >
            Jā, pārrakstīt
          </button>
          <button
            type="button"
            className="min-h-11 rounded-[10px] border border-[var(--iriss-line)] bg-white text-[12.5px] font-semibold text-[var(--iriss-ink)]"
            onClick={onNo}
          >
            Nē
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * "Dzēst" apstiprinājums: ierakstu noņem TIKAI poga "Jā" (fons, Escape un "Nē" - nekas nenotiek).
 * Tikai paslēpj šajā sarakstā; pavadzīme, PDF, Dropbox un Arhīvs paliek nemainīti.
 */
export function WaybillDismissDialog({ title, onYes, onNo }: { title: string; onYes: () => void; onNo: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onNo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNo]);
  const backdropClose = useModalBackdropClose(onNo);
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0f172a66] p-4" {...backdropClose}>
      <div
        className="w-full max-w-[360px] rounded-2xl border border-[var(--iriss-line)] bg-white p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-dismiss-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="wb-dismiss-title" className="m-0 text-[15px] font-semibold text-[var(--iriss-ink)] [overflow-wrap:anywhere]">
          Noņemt no saraksta{title ? ` - ${title}` : ""}?
        </h3>
        <p className="mt-2 text-[13px] leading-snug text-[#5e636e]">
          Ieraksts pazudīs tikai no šī saraksta. Pavadzīme, PDF un Arhīvs paliek nemainīti.
        </p>
        <div className="mt-3.5 flex flex-col gap-2">
          <button type="button" className="h-10 rounded-[10px] bg-[var(--iriss-graphite)] text-[12.5px] font-semibold text-white" onClick={onYes}>
            Jā
          </button>
          <button
            type="button"
            className="h-10 rounded-[10px] border border-[var(--iriss-line)] bg-white text-[12.5px] font-semibold text-[var(--iriss-ink)]"
            onClick={onNo}
          >
            Nē
          </button>
        </div>
      </div>
    </div>
  );
}

/** Viens pieprasījums ar dzīvo statusu: josla pēc reālā soļa, 3 soļi, skaidrs "Izdota". */
export function WaybillLiveRow({
  row,
  onRetry,
  onCancel,
  onDismiss,
  onReplace,
}: {
  row: WaybillMobileRequestRow;
  onRetry?: (id: string) => void;
  /** Atver «Pārrakstīt» apstiprinājumu (pats neko nesūta). */
  onReplace?: (row: WaybillMobileRequestRow) => void;
  /** Atver atcelšanas logu (pats neko neatceļ). */
  onCancel?: (row: WaybillMobileRequestRow) => void;
  /** Atver apstiprinājumu (pats neko nenoņem). */
  onDismiss?: (row: WaybillMobileRequestRow) => void;
}) {
  const { step, pct, text } = row.progress;
  const line = row.line || text;
  const bad = row.tone === "bad";
  const done = step === 3 && !bad;
  return (
    <div className={`${styles.req} ${done ? styles.reqDone : ""}`} data-request={row.id}>
      <div className={styles.reqTop}>
        <div className={styles.reqMain}>
          <p className={styles.reqTitle}>{row.title}</p>
          <p className={styles.reqSub}>{row.sub}</p>
        </div>
        <span className={`${styles.chip} ${TONE_CLASS[row.tone]}`}>
          {done ? <Check className="mr-0.5 inline h-3 w-3 align-[-2px]" strokeWidth={3} aria-hidden /> : null}
          {row.label}
        </span>
        {/* 20.11: izdotai ar «Saglabāt PDF» virsrakstā PDF saites nav (bija dublikāts). */}
        {row.pdfUrl && !row.savePdfHref ? (
          <a className={styles.link} href={row.pdfUrl} target="_blank" rel="noopener noreferrer">
            PDF
          </a>
        ) : null}
        {row.canRetry && onRetry && !row.canCancel ? (
          <button type="button" className={styles.link} onClick={() => onRetry(row.id)}>
            Atkārtot
          </button>
        ) : null}
        {row.canDismiss && onDismiss ? (
          <button type="button" className={styles.link} onClick={() => onDismiss(row)}>
            Dzēst
          </button>
        ) : null}
      </div>
      {row.stale ? (
        <p className={styles.progText}>Novecojis: vairāk nekā 24 h bez virzības. Ja vajag, izveido no jauna.</p>
      ) : row.writtenOff ? (
        <p className={styles.progText}>{line}</p>
      ) : (
        <>
          <div
            className={`${styles.prog} ${bad ? styles.progBad : done ? styles.progOk : ""}`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-valuetext={text}
            aria-label={`Pavadzīmes statuss: ${row.label}, solis ${step} no 3`}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <ol className={styles.steps}>
            {STEP_LABELS.map((label, i) => (
              <li key={label} className={i + 1 < step || done ? styles.stepDone : i + 1 === step ? (bad ? styles.stepBad : styles.stepNow) : ""}>
                {label}
              </li>
            ))}
          </ol>
          <p className={`${styles.progText} ${bad ? styles.progTextBad : ""}`}>{line}</p>
          {row.note ? <p className={styles.progNote}>{row.note}</p> : null}
        </>
      )}
      {row.replaceWaybillNo && onReplace ? (
        <>
          <div className={styles.rowActions}>
            <button type="button" className={styles.rowBtn} onClick={() => onReplace(row)}>
              {waybillReplaceButtonText(row.replaceWaybillNo)}
            </button>
          </div>
          {row.plateStatusStale ? <p className={styles.progNote}>{WAYBILL_PLATE_STATUS_STALE_TEXT}</p> : null}
        </>
      ) : null}
      {row.canCancel && onCancel ? (
        <div className={styles.rowActions}>
          <button type="button" className={styles.rowBtn} onClick={() => onCancel(row)}>
            Atcelt pieprasījumu
          </button>
          {row.canRetry && onRetry ? (
            <button type="button" className={styles.rowBtn} onClick={() => onRetry(row.id)}>
              Atkārtot
            </button>
          ) : null}
        </div>
      ) : null}
      <WaybillRowSavePdf row={row} />
    </div>
  );
}

/** "Saglabāt PDF" + Dropbox kļūda adminam (tikai Izdota; kolēģim tikai paša pieprasītās). */
function WaybillRowSavePdf({ row }: { row: WaybillMobileRequestRow }) {
  return (
    <>
      {row.savePdfHref ? (
        <IrissWaybillSavePdfButton href={row.savePdfHref} fileName={row.pdfFileName} className={styles.savePdf} />
      ) : null}
      {row.dropboxError ? <p className={styles.dropboxErr}>Dropbox nav saglabāts: {row.dropboxError}</p> : null}
    </>
  );
}

/**
 * "Kā tas strādā" (v3, Nils 27.10): aizverams bloks, 4 īsi soļi un «Jāzina» punktos (agrāk 5 gari teksti).
 * Dizains v0.3: grafīta numuri, bez zilā.
 */
export function IrissWaybillHowItWorks({ plates }: { plates: readonly string[] }) {
  void plates;
  return (
    <details className={styles.how}>
      <summary className={styles.howSummary}>
        <span>
          <span className={styles.howTitle}>Kā tas strādā</span>
          <span className={styles.howLead}>Aivars izveido CSDD pavadzīmi un atsūta PDF. Parasti pāris minūtēs.</span>
        </span>
        <svg className={styles.howChevron} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 6l6 6-6 6" />
        </svg>
      </summary>
      <ol className={styles.howSteps}>
        <li>
          <span className={styles.num}>1</span>
          <p>
            <b>Numurs.</b> Ja aizņemts, jaunā pavadzīme pārtrauks veco (vispirms pajautās).
          </p>
        </li>
        <li>
          <span className={styles.num}>2</span>
          <p>
            <b>Auto.</b> No saraksta - tikai laiks un pārstāvis. Cits - marka, modelis, adrese.
          </p>
        </li>
        <li>
          <span className={styles.num}>3</span>
          <p>
            <b>Laiks.</b> 1, 12, 48 h vai Cits (līdz {WAYBILL_VALID_MAX_HOURS} h). Derīga no šī brīža.
          </p>
        </li>
        <li>
          <span className={styles.num}>4</span>
          <p>
            <b>Izveidot.</b> Gaida - Izveido - Izdota, tad PDF un paziņojums telefonā.
          </p>
        </li>
      </ol>
      {/* Nils 27.10: «Jāzina» atsevišķā tumšākā piezīmes kartītē, katra lieta savā rindā. */}
      <aside className={styles.howNote} aria-label="Jāzina">
        <p className={styles.howKnowTitle}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </svg>
          Jāzina
        </p>
        <ul className={styles.howKnow}>
          <li>Numuru salīdzināšana - CSDD Tukumā. Citu vietu raksti komentārā.</li>
          <li>Komentārs ir tikai piezīme Aivaram (līdz {NOTE_UNTRUSTED_MAX} zīmēm), ne komanda.</li>
          <li>Visas vecās pavadzīmes ir Arhīvā.</li>
        </ul>
      </aside>
    </details>
  );
}

/** Arhīvā: vecie pieprasījumi (novecojuši, vecas kļūdas, beigušās). Dati netiek mainīti. */
export function IrissWaybillRequestArchive() {
  const [data, setData] = useState<{ requests: WaybillRequest[]; replies: WaybillAivarsReply[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/admin/iriss/waybill-requests", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { requests?: WaybillRequest[]; replies?: WaybillAivarsReply[] } | null;
        if (!cancelled && res.ok && Array.isArray(json?.requests)) {
          setData({ requests: json.requests, replies: Array.isArray(json.replies) ? json.replies : [] });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const rows = useMemo(
    () => (data ? waybillMobileRequestRows(data.requests, data.replies, 30, { which: "archive" }) : []),
    [data],
  );
  if (!rows.length) return null;
  return (
    <div className={`${styles.mf} mt-4`}>
      <div className={styles.secTitle}>
        <span>Vecie pieprasījumi</span>
        <span className={styles.count}>{rows.length}</span>
      </div>
      <div className={styles.list}>
        {rows.map((row) => (
          <div key={row.id} className={styles.req}>
            <div className={styles.reqTop}>
              <div className={styles.reqMain}>
                <p className={styles.reqTitle}>{row.title}</p>
                <p className={styles.reqSub}>{row.stale ? `${row.sub} · 24 h bez virzības` : row.sub}</p>
              </div>
              <span className={`${styles.chip} ${TONE_CLASS[row.tone]}`}>{row.label}</span>
              {row.pdfUrl ? (
                <a className={styles.link} href={row.pdfUrl} target="_blank" rel="noopener noreferrer">
                  PDF
                </a>
              ) : null}
            </div>
            <WaybillRowSavePdf row={row} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Auto ievade: uzreiz 2 izvēles. Noklusējumā neviens ceļš nav piespiests.
 * "Ar roku" rāda marku un modeli turpat formā (bez VIN, bez saraksta scroll).
 */
export function IrissWaybillAutoEntry({
  choice,
  car,
  manualBrandModel,
  isB192,
  b192Empty,
  showManual,
  showList,
  onChoose,
  onOpenList,
  onClearCar,
  onManualBrandModel,
}: {
  choice: WaybillAutoChoice;
  car: WaybillMobileCar | null;
  manualBrandModel: string;
  isB192: boolean;
  b192Empty: boolean;
  showManual: boolean;
  showList: boolean;
  onChoose: (choice: Exclude<WaybillAutoChoice, "none">) => void;
  onOpenList: () => void;
  onClearCar: () => void;
  onManualBrandModel: (value: string) => void;
}) {
  return (
    <>
      <div className={styles.seg2} role="group" aria-label="Auto ievade">
        <button
          type="button"
          aria-pressed={choice === "list"}
          className={`${styles.pick} ${choice === "list" ? styles.on : ""}`}
          onClick={() => onChoose("list")}
        >
          No saraksta
        </button>
        <button
          type="button"
          aria-pressed={choice === "manual"}
          className={`${styles.pick} ${choice === "manual" ? styles.on : ""}`}
          onClick={() => onChoose("manual")}
        >
          Cits
        </button>
      </div>
      {/* Nils 27.10: pogās viens vārds, skaidrojums vienā rindā zem tām (agrāk divrindu pogas). */}
      <div className={styles.help}>
        <AdminInfoTip label="Par auto izvēli">No saraksta - tirdzniecībā pieņemti auto. Cits - ieraksti marku un modeli.</AdminInfoTip>
      </div>
      {showManual ? (
        <div className={styles.sub}>
          <input
            className={styles.input}
            value={manualBrandModel}
            onChange={(e) => onManualBrandModel(e.target.value)}
            maxLength={120}
            placeholder="Marka, modelis"
            aria-label="Marka, modelis"
            autoComplete="off"
          />
          <CsddModelHintButton brandModel={manualBrandModel} onApply={onManualBrandModel} />
        </div>
      ) : null}
      {showList && b192Empty ? (
        <div className={`${styles.carEmpty} ${styles.sub}`}>
          <span className={styles.carEmptyIcon} aria-hidden>
            <Car className="h-5 w-5" aria-hidden />
          </span>
          <h4>Nav Dzintarzemes auto sarakstā</h4>
          <p>
            Šobrīd nav tirdzniecībā pieņemts neviens auto SIA Dzintarzeme Auto vārdā. Tiklīdz Aivars pieņem - tas parādīsies šeit
            automātiski.
          </p>
          <button type="button" className={styles.manualBtn} onClick={() => onChoose("manual")}>
            Rakstīt auto ar roku
          </button>
        </div>
      ) : null}
      {showList && !b192Empty ? (
        <div className={`flex items-center gap-2 ${styles.sub}`}>
          <button type="button" className={styles.select} onClick={onOpenList}>
            <span className={styles.selectMain}>
              {car ? (
                <>
                  <span className={styles.selectTitle}>{car.brandModel || car.vin}</span>
                  {car.vin ? <span className={`${styles.selectSub} ${styles.mono}`}>{car.vin}</span> : null}
                  {car.accepted ? <span className={`${styles.tag} ${styles.tagOk}`}>Pieņemts tirdzniecībā</span> : null}
                </>
              ) : (
                <>
                  <span className={`${styles.selectTitle} ${styles.placeholder}`}>Izvēlies auto</span>
                  <span className={styles.selectSub}>tirdzniecībā pieņemtie</span>
                </>
              )}
            </span>
            <ChevronDown className={`h-[18px] w-[18px] ${styles.chev}`} aria-hidden />
          </button>
          {car ? (
            <button type="button" aria-label="Notīrīt auto" className={`${styles.pick} shrink-0 px-3`} onClick={onClearCar}>
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}
      {isB192 && showList && !b192Empty ? (
        <div className={styles.help}>
          <AdminInfoTip label="Par B192 sarakstu">
            Rādīti tikai auto, kas <b>pieņemti</b> tirdzniecībā SIA Dzintarzeme Auto vārdā. SIA ĪRISS auto šim numuram netiek rādīti.
          </AdminInfoTip>
        </div>
      ) : null}
      {(showManual && manualBrandModel.trim()) || (car && !car.accepted) ? (
        <span className={styles.tag}>Nav tirdzniecībā pieņemto auto sarakstā</span>
      ) : null}
    </>
  );
}

/**
 * 19.11: CSDD modeļu sarakstā nav «XC90 2.4 D5 Edition» -> automātika nodod Aivaram. Ieteikums «CSDD modelis: XC90»;
 * lauks mainās TIKAI pēc pieskāriena (nosūtītais teksts citādi paliek, kā ierakstīts).
 */
export function CsddModelHintButton({ brandModel, onApply }: { brandModel: string; onApply: (value: string) => void }) {
  const hint = csddModelHint(brandModel);
  if (!hint) return null;
  return (
    <button type="button" className={styles.modelHint} onClick={() => onApply(hint.apply)} aria-label={`Lietot CSDD modeli ${hint.model}`}>
      CSDD modelis: <b>{hint.model}</b>
    </button>
  );
}

/** Auto izvēles loga virsraksts un apakšvirsraksts (telefona lapa un datora logs - viens teksts). */
export function waybillCarPickerHeading(cars: WaybillTradeCar[] | null, opts: { isB192: boolean; fromAutoparks: boolean }): {
  title: string;
  subtitle: string;
} {
  const title = opts.isB192 ? "Dzintarzeme Auto - pieņemtie" : "Tirdzniecībā pieņemtie auto";
  const subtitle =
    cars === null
      ? "Ielādē..."
      : opts.isB192
        ? `${cars.length} auto - tikai šī numura (B192-7) firma`
        : opts.fromAutoparks
          ? `${cars.length} auto no Autoparka - CSDD reģistrs vēl nav nolasīts`
          : `${cars.length} auto`;
  return { title, subtitle };
}

/** Datora platums (no md, 768px) - tas pats slieksnis kā `md:` klasēm. Serverī un pirms mount - false (telefons). */
export function useWaybillDesktopMedia(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(IRISS_DESKTOP_MEDIA);
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  return desktop;
}

/**
 * Datora auto izvēles logs (centrā, portālā virs lapas). Telefona lapa `AdminMobileSheet` ir `md:hidden`, tāpēc datorā
 * poga «Izvēlies auto» atvēra neredzamu logu un nekas nenotika (20.11). Saraksts ritinās loga iekšā, meklēšana paliek augšā.
 */
export function IrissWaybillCarPickerDialog({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const backdropClose = useModalBackdropClose(onClose);
  return (
    <AdminBodyPortal>
      <div
        className={`fixed inset-0 ${Z_INDEX_TW.drawer} flex items-center justify-center bg-[#0f172a66] p-4`}
        data-waybill-car-dialog=""
        {...backdropClose}
      >
        <div
          className={`${styles.mf} flex max-h-[85dvh] w-full max-w-[460px] flex-col rounded-2xl border border-[var(--iriss-line)] bg-white p-4`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="m-0 shrink-0 text-[15px] font-semibold text-[var(--iriss-ink)]">{title}</h3>
          <p className="mt-1 shrink-0 text-[12px] text-[var(--iriss-ink-2)]">{subtitle}</p>
          <div className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
          <button
            type="button"
            className="mt-3 h-10 w-full shrink-0 rounded-[10px] border border-[var(--iriss-line)] bg-white text-[12.5px] font-semibold text-[var(--iriss-ink)]"
            onClick={onClose}
          >
            Aizvērt
          </button>
        </div>
      </div>
    </AdminBodyPortal>
  );
}

/** Auto izvēle: telefonā apakšējā lapa (#1022 ritināšana), datorā logs centrā. */
export function IrissWaybillCarPickerPopup({
  open,
  cars,
  isB192,
  fromAutoparks,
  selected,
  onChoose,
  onClose,
}: {
  open: boolean;
  cars: WaybillTradeCar[] | null;
  isB192: boolean;
  fromAutoparks: boolean;
  selected: string;
  onChoose: (car: WaybillMobileCar | "manual") => void;
  onClose: () => void;
}) {
  const desktop = useWaybillDesktopMedia();
  const { title, subtitle } = waybillCarPickerHeading(cars, { isB192, fromAutoparks });
  const picker = <IrissWaybillCarPicker cars={cars} selected={selected} onChoose={onChoose} ownerBadge={isB192 ? "DZA" : undefined} inSheet />;
  if (desktop) {
    return open ? (
      <IrissWaybillCarPickerDialog title={title} subtitle={subtitle} onClose={onClose}>
        {picker}
      </IrissWaybillCarPickerDialog>
    ) : null;
  }
  return (
    <AdminMobileSheet open={open} title={title} subtitle={subtitle} onClose={onClose}>
      {picker}
    </AdminMobileSheet>
  );
}

export function IrissWaybillCarPicker({
  cars,
  selected,
  onChoose,
  ownerBadge,
  inSheet = false,
}: {
  cars: WaybillTradeCar[] | null;
  /** VIN vai marka izvēlētajam auto; "manual" = ar roku. */
  selected: string;
  onChoose: (car: WaybillMobileCar | "manual") => void;
  /** Pārraksta rindas birku (piem. "DZA" B192-7 sarakstam, kur visi auto jau ir pieņemti); citādi "Pieņemts"/statusa birka kā parasti. */
  ownerBadge?: string;
  /** Telefona apakšējā logā (AdminMobileSheet): saraksts ritinās kopā ar logu, meklēšana paliek augšā. Bez tā saraksta augstums
   * tika rēķināts no visa ekrāna (100dvh), un apakšējās rindas palika zem loga malas (19.11). */
  inSheet?: boolean;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => filterWaybillTradeCars(cars ?? [], query), [cars, query]);
  return (
    <div className={inSheet ? `${styles.picker} ${styles.pickerInSheet}` : styles.picker} data-in-sheet={inSheet ? "true" : undefined}>
      <div className={styles.searchBar}>
        <input
          type="search"
          className={styles.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Marka, modelis vai VIN"
          aria-label="Meklēt auto"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div className={styles.list}>
        {cars === null ? <p className={styles.empty}>Ielādē...</p> : null}
        {cars !== null && shown.length === 0 ? (
          <p className={styles.empty}>{cars.length ? "Nekas nav atrasts." : "Nav tirdzniecībā pieņemto auto."}</p>
        ) : null}
        {shown.map((car) => {
          const on = Boolean(selected) && (selected === car.vin || selected === car.brandModel);
          return (
            <button
              key={car.id}
              type="button"
              className={`${styles.row} ${on ? styles.on : ""}`}
              aria-pressed={on}
              onClick={() => onChoose({ id: car.id, brandModel: car.brandModel, vin: car.vin, accepted: car.accepted === true, owner: car.owner })}
            >
              <span className={styles.rowMain}>
                <span className={styles.rowTitle}>{car.brandModel || "Auto"}</span>
                <span className={styles.rowSub}>
                  {car.vin ? <span className={styles.mono}>{car.vin}</span> : null}
                  {car.vin && car.year ? " · " : ""}
                  {car.year}
                </span>
              </span>
              {ownerBadge ? (
                <span className={`${styles.tag} ${styles.tagAcc}`}>{ownerBadge}</span>
              ) : car.accepted ? (
                <span className={`${styles.tag} ${styles.tagOk}`}>Pieņemts</span>
              ) : car.statusLabel ? (
                <span className={styles.tag}>{car.statusLabel}</span>
              ) : null}
              <span className={styles.check} aria-hidden>
                {on ? "✓" : ""}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          className={`${styles.row} ${styles.manual} ${selected === "manual" ? styles.on : ""}`}
          onClick={() => onChoose("manual")}
        >
          <span className={styles.rowMain}>
            <span className={styles.rowTitle}>Cits auto - ierakstīt ar roku</span>
            <span className={styles.rowSub}>Marka un modelis</span>
          </span>
          <span className={styles.check} aria-hidden>
            <ChevronRight className="h-4 w-4" />
          </span>
        </button>
      </div>
    </div>
  );
}
