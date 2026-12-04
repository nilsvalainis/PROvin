"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  addCustomDealerSignal,
  addManualDealerSignal,
  DEALER_SIGNAL_ADMIN_KIND_LV,
  DEALER_SIGNAL_CUSTOM_KIND,
  DEALER_SIGNAL_KINDS,
  DEALER_SIGNAL_TITLES,
  DEALER_SIGNAL_TONE_LABEL_LV,
  DEALER_SIGNAL_TONES,
  DEALER_SIGNALS_AUDIT_INFO,
  DEALER_SIGNALS_SECTION_TITLE,
  dealerSignalsActiveCount,
  dealerSignalsEffective,
  dealerSignalsMissingTranslations,
  dealerSignalsPdfRows,
  dealerSignalDefaultText,
  dealerSignalDefaultTitle,
  dealerSignalDefaultTone,
  dealerSignalItemKey,
  dealerSignalsCanAddCustom,
  dealerSignalTitle,
  isDealerSignalStandardText,
  isDealerSignalStandardTitle,
  isDealerSignalTextAllowed,
  patchDealerSignalItem,
  regenerateDealerSignalsFromData,
  dealerSignalTone,
  removeDealerSignal,
  setDealerSignalTone,
  tidyDealerSignalText,
  withDealerSignalTranslations,
  type DealerSignalKind,
  type DealerSignalsDetected,
  type DealerSignalsState,
  type DealerSignalTone,
  type DealerSignalTrMap,
} from "@/lib/dealer-signals";

/** Admin etiķetes krāsa pēc signāla krāsas (Nils 29.11 palete: ikonas tonis). */
const TONE_LABEL_CLASS: Record<DealerSignalTone, string> = {
  red: "text-[#B42318]",
  orange: "text-[#B45309]",
  blue: "text-[#0061D2]",
  green: "text-[#15803D]",
  neutral: "text-[var(--color-provin-muted)]",
};

/** «+ Pievienot signālu» izvēlnē - tipa noklusējuma krāsa. */
const ADD_MENU_TONE_CLASS: Record<DealerSignalTone, string> = {
  red: "text-[#B42318]",
  orange: "text-[#B45309]",
  blue: "text-[#0061D2]",
  green: "text-[#15803D]",
  neutral: "text-[var(--color-apple-text)]",
};

/** Krāsu apļi (joslas tonis): sarkans, oranžs, zils, zaļš, parasts. */
const TONE_DOT_CLASS: Record<DealerSignalTone, string> = {
  red: "bg-[#FF4D4D]",
  orange: "bg-[#D97706]",
  blue: "bg-[#0061D2]",
  green: "bg-[#16A34A]",
  neutral: "bg-[#F8FAFC] border border-[#CBD5E1]",
};

/** Priekšskata rinda (kā PDF): tonēts fons, burti tumši. */
const TONE_PREVIEW_ROW: Record<DealerSignalTone, string> = {
  red: "bg-[#FDECEC] text-[#0F172A]",
  orange: "bg-[#FFF4E5] text-[#0F172A]",
  blue: "bg-[#E8F1FC] text-[#0F172A]",
  green: "bg-[#EAF7EF] text-[#0F172A]",
  neutral: "bg-[#F8FAFC] text-[#0F172A]",
};

/** Krāsas izvēle: 5 apļi (Sarkans / Oranžs / Zils / Zaļš / Parasts), strādā ar tap. */
export function DealerSignalTonePicker({
  kind,
  tone,
  onPick,
  touch = false,
}: {
  /** Ieraksta atslēga (tips vai `custom:<id>`). */
  kind: string;
  tone: DealerSignalTone;
  onPick: (tone: DealerSignalTone) => void;
  touch?: boolean;
}) {
  return (
    <span role="radiogroup" aria-label="Krāsa" data-dealer-signal-tone-picker={kind} className="flex items-center gap-0.5">
      {DEALER_SIGNAL_TONES.map((t) => {
        const sel = t === tone;
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={sel}
            aria-label={DEALER_SIGNAL_TONE_LABEL_LV[t]}
            title={DEALER_SIGNAL_TONE_LABEL_LV[t]}
            data-dealer-signal-tone={t}
            onClick={() => onPick(t)}
            className={`${touch ? "h-11 w-11" : "h-6 w-6"} inline-flex items-center justify-center rounded-full`}
          >
            <span
              aria-hidden="true"
              className={`${touch ? "h-6 w-6" : "h-3.5 w-3.5"} rounded-full ${TONE_DOT_CLASS[t]} ${sel ? "ring-2 ring-[#1d1d1f] ring-offset-1" : "opacity-60"}`}
            />
          </button>
        );
      })}
    </span>
  );
}

/**
 * Dīlera PDF «Signāli ārpus dīlera datiem» (Nils 27.11): slēdzis «Nav PDF / Ir PDF» (Nils 29.11: noklusējums ieslēgts),
 * katram atrastajam signālam ķeksis + labojams teksts, «Pārģenerēt no datiem» un priekšskatījums.
 * Saglabā workspace laukā `dealerSignals`.
 */

/**
 * Ko rādīt redaktorā un pogā (Nils 29.11): efektīvais stāvoklis - bez saglabāta stāvokļa slēdzis ieslēgts
 * un atrastie signāli ķeksēti; saglabātajam klāt tikai jauni atrastie tipi. Bez saglabāšanas.
 */
export function dealerSignalsEditorView(
  stored: DealerSignalsState | null | undefined,
  detect: () => DealerSignalsDetected,
): DealerSignalsState {
  return dealerSignalsEffective(stored, detect());
}

/** Poga «Signāli» (Nils 29.11): ir signāli PDF -> spilgti sarkana ar skaitu; nav -> parastā krāsa. */
export const DEALER_SIGNALS_BUTTON_ACTIVE_CLASS = "bg-[#DC2626] text-white hover:bg-[#B91C1C]";

/** Balts aplis ar sarkanu ciparu (skaits). */
export function DealerSignalsCountBadge({ count, touch = false }: { count: number; touch?: boolean }) {
  return (
    <span
      data-dealer-signals-count={count}
      aria-label={`${count} signāli PDF`}
      className={`inline-flex ${touch ? "h-6 min-w-6 text-[13px]" : "h-[18px] min-w-[18px] text-[11px]"} items-center justify-center rounded-full bg-white px-1 font-bold leading-none text-[#DC2626]`}
    >
      {count}
    </span>
  );
}

type TranslateFn = (lang: Exclude<ClientReportLang, "lv">, texts: DealerSignalTrMap) => Promise<DealerSignalTrMap>;

/** Tas pats tulkošanas ceļš kā PDF komentāriem (`/api/admin/report-translate`). Atslēgas - teksta un nosaukuma vietas. */
export function dealerSignalsReportTranslate(sessionId: string): TranslateFn {
  return async (lang, texts) => {
    const body: Record<string, string> = {};
    for (const [slot, t] of Object.entries(texts)) {
      if (t) body[`dealerSignal.${slot}`] = t;
    }
    const res = await fetch("/api/admin/report-translate", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, lang, texts: body }),
    });
    if (!res.ok) throw new Error(`translate_${res.status}`);
    const data = (await res.json().catch(() => ({}))) as { texts?: Record<string, string> };
    const out: DealerSignalTrMap = {};
    for (const slot of Object.keys(texts)) {
      const t = data.texts?.[`dealerSignal.${slot}`];
      if (typeof t === "string" && t.trim()) out[slot] = t;
    }
    return out;
  };
}

/**
 * Klienta valodas priekšskats (Nils 27.11): labotā LV teksta tulkojumu pieprasa pēc pauzes un saglabā
 * stāvoklī (`tr`) - PDF lieto tieši to, ko admins redzēja.
 */
function useDealerSignalsTranslation(
  state: DealerSignalsState,
  lang: ClientReportLang,
  onChange: (next: DealerSignalsState) => void,
  translate: TranslateFn | null,
): "idle" | "busy" | "error" {
  const [phase, setPhase] = useState<"idle" | "busy" | "error">("idle");
  const stateRef = useRef(state);
  stateRef.current = state;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const missing = lang === "lv" || !translate ? {} : dealerSignalsMissingTranslations(state, lang);
  const key = JSON.stringify(missing);
  useEffect(() => {
    if (lang === "lv" || !translate || key === "{}") {
      setPhase("idle");
      return;
    }
    let cancelled = false;
    const texts = JSON.parse(key) as DealerSignalTrMap;
    const t = window.setTimeout(() => {
      setPhase("busy");
      translate(lang, texts)
        .then((out) => {
          if (cancelled) return;
          const pairs: Partial<Record<string, { src: string; text: string }>> = {};
          for (const slot of Object.keys(texts)) {
            const src = texts[slot];
            const text = out[slot];
            if (src && text) pairs[slot] = { src, text: tidyDealerSignalText(text) };
          }
          const next = withDealerSignalTranslations(stateRef.current, lang, pairs);
          if (next !== stateRef.current) onChangeRef.current(next);
          // Tulkojumā cipari / avots vai trūkst -> PDF būs standarta teksts (rāda sarkanā).
          const allOk = Object.keys(texts).every((k) => {
            const p = pairs[k];
            return Boolean(p && isDealerSignalTextAllowed(p.text));
          });
          setPhase(allOk ? "idle" : "error");
        })
        .catch(() => {
          if (!cancelled) setPhase("error");
        });
    }, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [key, lang, translate]);
  return phase;
}

/**
 * Signāla lauks (Nils 02.12): kamēr admins raksta, lauks rāda tieši ievadīto (arī iztukšotu) - standarta teksts
 * atgriežas tikai pēc iziešanas no lauka. Teksta lauks aug līdz saturam (garš teksts nav apgriezts).
 */
function DealerSignalField({
  value,
  onValue,
  multiline = false,
  className,
  ...rest
}: {
  value: string;
  onValue: (v: string) => void;
  multiline?: boolean;
  className: string;
  placeholder?: string;
  "aria-label": string;
  "aria-invalid": boolean;
  title?: string;
  "data-dealer-signal-title-input"?: string;
  "data-dealer-signal-text-input"?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const shown = draft ?? value;
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [shown]);
  const handlers = {
    value: shown,
    onFocus: () => setDraft(value),
    onBlur: () => setDraft(null),
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      onValue(e.target.value);
    },
  };
  if (multiline) {
    return (
      <textarea
        ref={areaRef}
        rows={Math.min(6, Math.max(1, Math.ceil(shown.length / 36)))}
        className={`${className} resize-none overflow-hidden`}
        {...rest}
        {...handlers}
      />
    );
  }
  return <input type="text" className={className} {...rest} {...handlers} />;
}

/**
 * «+ Pievienot signālu» izvēlne (Nils 27.11): visi tipi; jau esošais (automātisks vai manuāls) - neaktīvs.
 * Teksta krāsa - tipa noklusējuma krāsa PDF (sarkans / oranžs / parasts).
 */
export function DealerSignalsAddMenu({
  state,
  onAdd,
  onAddCustom,
  touch = false,
}: {
  state: DealerSignalsState;
  onAdd: (kind: DealerSignalKind) => void;
  /** Nils 01.12 (B13): brīvs ieraksts ar paša nosaukumu un tekstu. */
  onAddCustom?: () => void;
  touch?: boolean;
}) {
  const present = new Set<string>(state.items.map((i) => i.kind));
  return (
    <div role="menu" aria-label="Pievienot signālu" data-dealer-signals-add-menu className="flex flex-col gap-1">
      {onAddCustom ? (
        <button
          type="button"
          role="menuitem"
          disabled={!dealerSignalsCanAddCustom(state)}
          data-dealer-signals-add-kind={DEALER_SIGNAL_CUSTOM_KIND}
          onClick={() => onAddCustom()}
          className={`${touch ? "min-h-11 text-[15px]" : "h-7 text-[12px]"} rounded-lg border border-dashed border-[var(--admin-border-subtle)] px-2.5 text-left font-semibold text-[var(--color-apple-text)] disabled:cursor-default disabled:opacity-40`}
        >
          Brīvs ieraksts (savs nosaukums)
        </button>
      ) : null}
      {DEALER_SIGNAL_KINDS.map((kind) => {
        const has = present.has(kind);
        return (
          <button
            key={kind}
            type="button"
            role="menuitem"
            disabled={has}
            data-dealer-signals-add-kind={kind}
            onClick={() => onAdd(kind)}
            className={`${touch ? "min-h-11 text-[15px]" : "h-7 text-[12px]"} rounded-lg border border-[var(--admin-border-subtle)] px-2.5 text-left font-semibold disabled:cursor-default disabled:opacity-40 ${ADD_MENU_TONE_CLASS[dealerSignalDefaultTone(kind)]}`}
          >
            {DEALER_SIGNAL_TITLES[kind].lv}
          </button>
        );
      })}
    </div>
  );
}

export function DealerSignalsEditor({
  state,
  onChange,
  onRegenerate,
  size = "desktop",
  previewLang = "lv",
  translate = null,
}: {
  state: DealerSignalsState;
  onChange: (next: DealerSignalsState) => void;
  /** Atgriež īsu paziņojumu (Nils 04.12, A5) - redaktors to parāda zem pogas. */
  onRegenerate: () => string | void;
  size?: "desktop" | "touch";
  /** Klienta (PDF) valoda - priekšskats un tulkojums šajā valodā. */
  previewLang?: ClientReportLang;
  translate?: TranslateFn | null;
}) {
  const touch = size === "touch";
  const on = state.enabled === true;
  const [addOpen, setAddOpen] = useState(false);
  const [regenNotice, setRegenNotice] = useState<string | null>(null);
  const rows = dealerSignalsPdfRows({ ...state, enabled: true }, previewLang);
  const pdfKeys = new Set(rows.map((r) => r.key));
  // Nils 02.12: pievienotais signāls jāredz uzreiz - rinda ritinās redzeslokā, brīvajam fokuss nosaukumā.
  const listRef = useRef<HTMLDivElement | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  useEffect(() => {
    if (!focusKey) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-dealer-signal-row="${focusKey}"]`);
    if (!row) return;
    row.scrollIntoView?.({ block: "nearest" });
    if (focusKey.startsWith(`${DEALER_SIGNAL_CUSTOM_KIND}:`)) row.querySelector<HTMLInputElement>("[data-dealer-signal-title-input]")?.focus();
    setFocusKey(null);
  }, [focusKey, state.items]);
  const trPhase = useDealerSignalsTranslation(state, previewLang, onChange, translate);
  // Nils 01.12: labojams arī nosaukums; vecais tulkojums vairs neatbilst - jauno pieprasa priekšskats.
  const setItem = (key: string, patch: { checked?: boolean; text?: string; title?: string }) =>
    onChange(patchDealerSignalItem(state, key, patch));
  const btn = touch
    ? "min-h-11 rounded-lg border border-[var(--admin-border-subtle)] px-3 text-[15px] font-semibold text-[var(--color-apple-text)]"
    : "h-7 rounded-lg border border-[var(--admin-border-subtle)] px-2.5 text-[11px] font-semibold text-[var(--color-apple-text)] hover:bg-black/[0.04]";
  return (
    <div className="flex flex-col gap-2 px-3" data-dealer-signals-editor>
      <div className="flex items-center justify-between gap-2">
        <span className={`${touch ? "text-[15px]" : "text-[12px]"} font-semibold text-[var(--color-apple-text)]`}>
          {DEALER_SIGNALS_SECTION_TITLE.lv}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          data-dealer-signals-switch
          onClick={() => onChange({ ...state, enabled: !on })}
          className={`inline-flex shrink-0 items-center gap-2 ${touch ? "min-h-11 text-[15px]" : "h-7 text-[11px]"} font-semibold text-[var(--color-apple-text)]`}
        >
          <span
            aria-hidden="true"
            className={`relative inline-block h-[18px] w-[32px] rounded-full transition-colors ${on ? "bg-[#047857]" : "bg-slate-300"}`}
          >
            <span
              className={`absolute left-0 top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-transform ${on ? "translate-x-[16px]" : "translate-x-[2px]"}`}
            />
          </span>
          {on ? "Ir PDF" : "Nav PDF"}
        </button>
      </div>
      {state.items.length === 0 ? (
        <p className={`${touch ? "text-[15px]" : "text-[12px]"} font-medium text-[#b42318]`}>Nav signālu</p>
      ) : (
        <div ref={listRef} className="flex flex-col gap-1.5" role="group" aria-label="Signāli">
          {state.items.map((it) => {
            const key = dealerSignalItemKey(it);
            const isCustom = it.kind === DEALER_SIGNAL_CUSTOM_KIND;
            const stored = it.text?.trim();
            const text =
              stored && !isDealerSignalStandardText(it.kind, stored, it.photos) ? it.text! : dealerSignalDefaultText(it, "lv");
            const storedTitle = it.title?.trim();
            const title =
              storedTitle && !isDealerSignalStandardTitle(it.kind, storedTitle) ? it.title! : isCustom ? "" : dealerSignalDefaultTitle(it, "lv");
            const bad = !isDealerSignalTextAllowed(text);
            // Brīvajam ierakstam pietiek ar nosaukumu vai tekstu (bez nosaukuma - «Cits ieraksts»).
            const badTitle = !isDealerSignalTextAllowed(title) || (isCustom && !title.trim() && (!text.trim() || bad));
            // Ķeksēts, bet PDF nebūs (piem. tukšs brīvais ieraksts) - sarkana atzīme, nevis klusa pazušana.
            const notInPdf = on && it.checked && !pdfKeys.has(key);
            const tone = dealerSignalTone(it);
            const field = `w-full rounded-md border bg-transparent px-2 py-1 ${touch ? "text-[16px]" : "text-[12px]"} leading-snug text-[var(--color-apple-text)]`;
            return (
              <div
                key={key}
                data-dealer-signal-row={key}
                data-dealer-signal-in-pdf={on && it.checked ? (notInPdf ? "false" : "true") : undefined}
                className={`grid ${touch ? "grid-cols-[auto_minmax(0,1fr)]" : "grid-cols-[auto_minmax(0,1fr)_auto]"} items-start gap-2 rounded-lg border p-2 ${notInPdf ? "border-[#b42318]" : "border-[var(--admin-border-subtle)]"} ${it.checked ? "" : "opacity-55"}`}
              >
                <input
                  type="checkbox"
                  aria-label={isCustom ? title || DEALER_SIGNAL_ADMIN_KIND_LV[it.kind] : DEALER_SIGNAL_ADMIN_KIND_LV[it.kind]}
                  className={`${touch ? "mt-3 h-5 w-5" : "mt-1.5 h-4 w-4"} rounded border-slate-300 text-[var(--color-provin-accent)]`}
                  checked={it.checked}
                  onChange={(e) => setItem(key, { checked: e.target.checked })}
                />
                <span className="flex min-w-0 flex-col gap-1">
                  <DealerSignalField
                    data-dealer-signal-title-input={key}
                    aria-label="Nosaukums"
                    placeholder={isCustom ? "Nosaukums" : undefined}
                    value={title}
                    aria-invalid={badTitle}
                    title={badTitle && title.trim() ? "Avota nosaukums - PDF būs standarta nosaukums" : undefined}
                    onValue={(v) => setItem(key, { title: v })}
                    className={`${field} font-semibold ${badTitle ? "border-[#b42318]" : "border-[var(--admin-border-subtle)]"}`}
                  />
                  <DealerSignalField
                    multiline
                    data-dealer-signal-text-input={key}
                    value={text}
                    aria-label="Teksts"
                    placeholder={isCustom ? "Teksts" : undefined}
                    aria-invalid={bad}
                    title={bad ? "Avota nosaukums - PDF būs standarta teksts" : undefined}
                    onValue={(v) => setItem(key, { text: v })}
                    className={`${field} ${bad ? "border-[#b42318]" : "border-[var(--admin-border-subtle)]"}`}
                  />
                </span>
                {/* Telefonā (Nils 02.12) krāsu apļi zem laukiem - citādi 5 × 44 px apļi saspiež laukus līdz ~20 px. */}
                <span
                  data-dealer-signal-row-tools
                  className={touch ? "col-start-2 flex flex-wrap items-center justify-between gap-x-2" : "mt-1.5 flex flex-col items-end gap-1"}
                >
                  <span
                    data-dealer-signal-kind-label={tone}
                    className={`whitespace-nowrap text-[10px] font-bold uppercase tracking-wide ${TONE_LABEL_CLASS[tone]}`}
                  >
                    {DEALER_SIGNAL_ADMIN_KIND_LV[it.kind]}
                  </span>
                  {notInPdf ? (
                    <span data-dealer-signal-not-in-pdf className="whitespace-nowrap text-[10px] font-bold text-[#b42318]">
                      Nav PDF
                    </span>
                  ) : null}
                  <DealerSignalTonePicker
                    kind={key}
                    tone={tone}
                    touch={touch}
                    onPick={(t) => onChange(setDealerSignalTone(state, key, t))}
                  />
                  {it.manual ? (
                    <span className="flex items-center gap-1">
                      <span data-dealer-signal-manual className="text-[10px] font-medium text-[var(--color-provin-muted)]">
                        Manuāls
                      </span>
                      <button
                        type="button"
                        data-dealer-signal-remove={key}
                        aria-label={`Noņemt: ${dealerSignalTitle(it, "lv")}`}
                        onClick={() => onChange(removeDealerSignal(state, key))}
                        className={`${touch ? "min-h-11 min-w-11 text-[18px]" : "h-5 w-5 text-[13px]"} rounded leading-none text-[var(--color-provin-muted)] hover:text-[#b42318]`}
                      >
                        ×
                      </button>
                    </span>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={btn}
          data-dealer-signals-regenerate
          onClick={() => setRegenNotice(onRegenerate() || "Pārģenerēts no datiem")}
        >
          Pārģenerēt no datiem
        </button>
        <button
          type="button"
          className={btn}
          data-dealer-signals-add
          aria-haspopup="true"
          aria-expanded={addOpen}
          onClick={() => setAddOpen((v) => !v)}
        >
          + Pievienot signālu
        </button>
      </div>
      {regenNotice ? (
        <p
          role="status"
          data-dealer-signals-regenerate-notice
          className={`${touch ? "text-[14px]" : "text-[11px]"} font-medium text-[var(--color-apple-text)]`}
        >
          {regenNotice}
        </p>
      ) : null}
      {addOpen ? (
        <DealerSignalsAddMenu
          state={state}
          touch={touch}
          onAdd={(kind) => {
            onChange(addManualDealerSignal(state, kind));
            setAddOpen(false);
            setFocusKey(kind);
          }}
          onAddCustom={() => {
            const added = addCustomDealerSignal(state);
            onChange(added.state);
            setAddOpen(false);
            setFocusKey(added.key);
          }}
        />
      ) : null}
      <div
        data-dealer-signals-preview
        className="rounded-lg border border-[var(--admin-border-subtle)] bg-white p-3 text-[11px] leading-snug text-[#0f172a]"
      >
        {!on || rows.length === 0 ? (
          <p className="text-[12px] font-medium text-[var(--color-provin-muted)]">Sadaļa nav PDF</p>
        ) : (
          <>
            <p className="mb-2 flex items-center justify-between gap-2 border-b border-[#E9EDF3] pb-1.5 text-[11px] font-bold uppercase tracking-[0.08em]">
              <span>{DEALER_SIGNALS_SECTION_TITLE[previewLang]}</span>
              {previewLang !== "lv" ? (
                <span data-dealer-signals-preview-lang className="text-[10px] text-[var(--color-provin-muted)]">
                  {previewLang.toUpperCase()}
                </span>
              ) : null}
            </p>
            <table className="w-full border-collapse">
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.key}
                    className={TONE_PREVIEW_ROW[r.tone]}
                    data-dealer-signal-preview-row={r.key}
                    data-dealer-signal-preview-tone={r.tone}
                  >
                    <td className="w-[38%] border-b border-white px-2 py-1.5 align-top font-bold">{r.title}</td>
                    <td className="border-b border-white px-2 py-1.5 align-top text-[#475569]">
                      {r.text}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[10px] text-[#64748b]">
              ⓘ {DEALER_SIGNALS_AUDIT_INFO[previewLang].lead}
              <span className="text-[#0061D2] underline">{DEALER_SIGNALS_AUDIT_INFO[previewLang].link}</span> ↗
            </p>
            {trPhase === "busy" ? (
              <p data-dealer-signals-tr="busy" className="mt-1 text-[11px] text-[var(--color-provin-muted)]">
                Tulko…
              </p>
            ) : trPhase === "error" ? (
              <p data-dealer-signals-tr="error" className="mt-1 text-[11px] font-medium text-[#b42318]">
                Tulkojums neizdevās - PDF būs standarta teksts
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export function AdminDealerSignalsMenu({
  state,
  detect,
  onChange,
  toneClass,
  disabled = false,
  previewLang = "lv",
  sessionId = null,
}: {
  /** Klienta (PDF) valoda priekšskatam. */
  previewLang?: ClientReportLang;
  /** Tulkošanai (bez tā priekšskats rāda standarta tekstu). */
  sessionId?: string | null;
  /** Saglabātais stāvoklis (`undefined` - vēl nav veidots). */
  state: DealerSignalsState | null | undefined;
  /** Aprēķina tikai atverot / pārģenerējot (ne katrā renderā). */
  detect: () => DealerSignalsDetected;
  onChange: (next: DealerSignalsState) => void;
  toneClass: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const detectRef = useRef(detect);
  detectRef.current = detect;
  // Nils 29.11: efektīvais stāvoklis vajadzīgs arī aizvērtai pogai (sarkana + skaits).
  const view = useMemo(() => dealerSignalsEditorView(state, () => detectRef.current()), [state, detect]);
  const count = dealerSignalsActiveCount(view);
  const translate = useMemo(() => (sessionId ? dealerSignalsReportTranslate(sessionId) : null), [sessionId]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        data-dealer-signals-button
        aria-haspopup="true"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        data-dealer-signals-active={count > 0 ? "true" : "false"}
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold tracking-tight disabled:opacity-40 ${count > 0 ? DEALER_SIGNALS_BUTTON_ACTIVE_CLASS : toneClass}`}
      >
        Signāli
        {count > 0 ? <DealerSignalsCountBadge count={count} /> : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label={DEALER_SIGNALS_SECTION_TITLE.lv}
          className="absolute bottom-[calc(100%+8px)] right-0 z-50 max-h-[70vh] w-[380px] overflow-y-auto rounded-xl border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] py-3 shadow-[0_12px_32px_rgba(15,23,42,0.16)]"
        >
          <DealerSignalsEditor
            state={view}
            previewLang={previewLang}
            translate={translate}
            onChange={onChange}
            onRegenerate={() => {
              const r = regenerateDealerSignalsFromData(view, detectRef.current());
              onChange(r.state);
              return r.notice;
            }}
          />
          <div className="mt-2 flex justify-end border-t border-[var(--admin-border-subtle)] px-3 pt-2">
            <button
              type="button"
              className="h-7 rounded-lg bg-[#1d1d1f] px-3 text-[11px] font-semibold text-white"
              onClick={() => setOpen(false)}
            >
              Gatavs
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
