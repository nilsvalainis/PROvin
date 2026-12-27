"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, MessageSquarePlus } from "lucide-react";

import { AdminAiGenerateButton } from "@/components/admin/AdminAiGenerateButton";
import { useAdminIsPhone } from "@/lib/use-admin-is-phone";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { aiAdminButtonOrder } from "@/lib/ai-admin-field-defaults";
import { aiAdminModelTierLabel, type AiAdminModelTier } from "@/lib/ai-admin-model-tier";

type Props = {
  label: string;
  /** Īss uzraksts ieteicamajai pogai (piem. «AI»); pilnais `label` paliek kā title/tooltip. Lieto, lai AI pogu grupa ietilptu vienā rindā. */
  shortLabel?: string;
  disabled?: boolean;
  busy?: boolean;
  demoOnly?: boolean;
  title?: string;
  dialogTitle?: string;
  dialogHint?: string;
  /** Ieteicamais līmenis šim laukam. UI rāda tikai Smart un PRO. */
  recommendedTier?: AiAdminModelTier;
  /** Ja norādīts — rāda tikai šīs pogas (piem. ātrajiem vērtējumiem tikai Gemini + Flash). */
  tiers?: readonly AiAdminModelTier[];
  /** Testiem: piespiedu telefona skats (citādi pēc ekrāna platuma). */
  phone?: boolean;
  onGenerate: (operatorNotes: string, modelTier: AiAdminModelTier) => void | Promise<void>;
};

const CONFIRM_CLASS: Record<AiAdminModelTier, string> = {
  pro: "bg-violet-600 hover:bg-violet-700",
  flash: "bg-emerald-600 hover:bg-emerald-700",
  lite: "bg-sky-600 hover:bg-sky-700",
  gemini: "bg-amber-600 hover:bg-amber-700",
  "gemini-flash": "bg-teal-600 hover:bg-teal-700",
};

const SHORT_LABEL: Record<AiAdminModelTier, string> = {
  "gemini-flash": "Smart",
  gemini: "Gemini",
  flash: "Sonnet",
  pro: "PRO",
  lite: "Haiku",
};

function confirmTierLabel(tier: AiAdminModelTier): string {
  return SHORT_LABEL[tier];
}

export function AdminAiGenerateWithPrefill({
  label,
  shortLabel,
  disabled,
  busy,
  demoOnly,
  title,
  dialogTitle = "Papildu piezīmes AI",
  dialogHint = "Ievadi norādes vai pilnu eksperta tekstu. AI apstrādā VISAS tēmas, ko tu ieliec - nedrīkst izlaist un nedrīkst izvēlēties, ko rakstīt. Ja liec rakstīt tikai par konkrētu, liekas rindas netiek pievienotas. Garu ielīmējumu nedrīkst būtiski saīsināt: garuma limiti tad neattiecas. Drīkst pārkārtot PROVIN stilā; faktus, datumus un secinājumus nedrīkst apgraizīt.",
  recommendedTier = "gemini-flash",
  tiers: tiersProp,
  phone: phoneProp,
  onGenerate,
}: Props) {
  const phoneMq = useAdminIsPhone();
  const phone = phoneProp ?? phoneMq;
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [pendingTier, setPendingTier] = useState<AiAdminModelTier>(recommendedTier);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const tiers = tiersProp?.length ? [...tiersProp] : aiAdminButtonOrder(recommendedTier);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => textareaRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  const openDialog = (tier: AiAdminModelTier) => {
    setPendingTier(tier);
    setOpen(true);
  };

  const close = () => {
    if (busy) return;
    setOpen(false);
  };

  const confirm = () => {
    const trimmed = notes.trim();
    // Teksts logā paliek: ja ģenerēšana neizdodas, tas nav jāraksta no jauna (27.12.2026).
    setOpen(false);
    void onGenerate(trimmed, pendingTier);
  };

  const backdropClose = useModalBackdropClose(close);

  return (
    <>
      {/* 22.11 makets v2: telefonā viena stikla poga «Ģenerēt»; modeli (Smart / PRO) izvēlas logā. */}
      {phone ? (
        <span className="amx inline-flex" data-ai-phone-generate>
          <button
            type="button"
            className="amx-pill"
            disabled={disabled || busy}
            aria-busy={busy}
            title={title ?? (demoOnly ? "AI pieejams tikai DEMO pasūtījumiem (drošības iemesli)" : label)}
            aria-label={`Ģenerēt: ${label}`}
            onClick={() => openDialog(recommendedTier)}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden /> : null}
            Ģenerēt
          </button>
        </span>
      ) : (
      <div className="inline-flex flex-wrap items-center gap-1">
        {tiers.map((tier) => (
          <AdminAiGenerateButton
            key={tier}
            label={tier === recommendedTier ? (shortLabel ?? label) : SHORT_LABEL[tier]}
            variant={tier}
            badge={tier === recommendedTier && !shortLabel}
            disabled={disabled}
            busy={busy}
            demoOnly={demoOnly}
            title={
              title ??
              (tier === recommendedTier
                ? shortLabel
                  ? `${label} (${aiAdminModelTierLabel(tier)}, ieteicams šim laukam)`
                  : `${aiAdminModelTierLabel(tier)}: ieteicams šim laukam`
                : undefined)
            }
            onClick={() => openDialog(tier)}
          />
        ))}
      </div>
      )}
      {open ? (
        <div
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 p-3 sm:items-center"
          role="presentation"
          {...backdropClose}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-lg rounded-xl border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] p-4 shadow-2xl max-h-[calc(100dvh-1.5rem-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-start gap-2">
              <MessageSquarePlus className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" aria-hidden />
              <div>
                <h3 id={titleId} className="text-sm font-semibold text-[var(--color-apple-text)]">
                  {dialogTitle}
                </h3>
                <p className="mt-1 text-[11px] leading-snug text-[var(--color-provin-muted)]">{dialogHint}</p>
                <p className="mt-1 text-[10px] font-medium text-[var(--color-provin-muted)]">
                  Modelis: {aiAdminModelTierLabel(pendingTier)}
                  {pendingTier === recommendedTier ? " (ieteicams šim laukam)" : null}
                  {pendingTier === "pro" ? " (dārgākais, tikai kad nospiež)" : null}
                </p>
              </div>
            </div>
            {phone && tiers.length > 1 ? (
              <div className="amx mb-3">
                <div className="amx-seg" role="tablist" aria-label="Modelis">
                  {tiers.map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      role="tab"
                      aria-selected={pendingTier === tier}
                      className="flex-1"
                      disabled={busy}
                      onClick={() => setPendingTier(tier)}
                    >
                      {SHORT_LABEL[tier]}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <textarea
              ref={textareaRef}
              className="mb-3 min-h-[120px] w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] leading-snug max-md:text-[16px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              placeholder="Piem., ņem vērā LTAB negadījumu 2022; paskaidro odometra kritumu; pievieno manu secinājumu par pārdevēju…"
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, 8000))}
              disabled={busy}
              aria-label="Papildu piezīmes AI ģenerēšanai"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 max-md:min-h-11 max-md:px-4 max-md:text-[15px]"
                disabled={busy}
                onClick={close}
              >
                Atcelt
              </button>
              <button
                type="button"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50 ${
                  phone ? "bg-[#0b3fa8] max-md:min-h-11 max-md:px-4 max-md:text-[15px]" : CONFIRM_CLASS[pendingTier]
                }`}
                disabled={busy}
                onClick={confirm}
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                Ģenerēt ({confirmTierLabel(pendingTier)})
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
