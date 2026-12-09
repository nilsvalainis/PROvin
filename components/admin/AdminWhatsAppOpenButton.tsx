"use client";

import { useCallback, useMemo } from "react";
import { adminCompactCopyBtnClass } from "@/components/admin/AdminClipboardButton";
import {
  fetchAdminWhatsappPrefill,
  type AdminWhatsappPrefillParams,
} from "@/lib/admin-whatsapp-prefill-client";
import { openWindowSyncThen } from "@/lib/admin-open-window";
import { normalizeWhatsAppPhoneDigits, telHrefForPhone, whatsAppChatUrl } from "@/lib/admin-whatsapp-phone";
import {
  ADMIN_CALL_BTN_CLASS,
  ADMIN_WHATSAPP_COMPACT_BTN_CLASS,
  ADMIN_WHATSAPP_LABELED_BTN_CLASS,
  ADMIN_WHATSAPP_LABELED_DISABLED_CLASS,
  ADMIN_WHATSAPP_ICON_BTN_CLASS,
  ADMIN_WHATSAPP_PILL_CLASS,
  ADMIN_WHATSAPP_PILL_DISABLED_CLASS,
} from "@/lib/admin-whatsapp-ui";

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M12.04 2C6.55 2 2.1 6.45 2.1 11.94c0 1.93.55 3.81 1.59 5.43L2 22l4.8-1.61a9.9 9.9 0 0 0 5.24 1.5h.01c5.49 0 9.95-4.45 9.95-9.95A9.96 9.96 0 0 0 12.04 2Zm0 18.1h-.01a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-2.85.95.95-2.78-.19-.29a8.1 8.1 0 0 1-1.25-4.33c0-4.49 3.65-8.14 8.14-8.14a8.1 8.1 0 0 1 5.76 2.38 8.08 8.08 0 0 1 2.38 5.76c0 4.48-3.65 8.13-8.14 8.13Zm4.46-6.06c-.24-.12-1.43-.7-1.65-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.95-1.22a7.34 7.34 0 0 1-1.35-1.67c-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.47-.4-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.4 1.37.51.58.18 1.11.15 1.53.09.47-.07 1.43-.58 1.63-1.13.2-.56.2-1.04.14-1.13-.06-.1-.22-.16-.46-.28Z"
      />
    </svg>
  );
}

function PhoneIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
    </svg>
  );
}

type PrefillSource =
  | { prefillMessage: string }
  | { templateId: string; templateParams?: Omit<AdminWhatsappPrefillParams, "templateId"> };

/** Blakus klienta tālrunim: atver WhatsApp sarunu (desktop app, tad wa.me). */
export function AdminWhatsAppOpenButton({
  phone,
  variant = "icon",
  prefillMessage,
  templateId = "wa.report_ready.audits",
  templateParams,
}: {
  phone: string;
  /** "labeled" - ikona + teksts "WhatsApp" (karte "Klients"); telefonā blakus poga "Zvanīt". */
  variant?: "icon" | "pill" | "labeled";
  /** Pasūtījuma kontekstā: jau renderēts servera teksts. */
  prefillMessage?: string;
  /** Ārpus pasūtījuma: šablons no Blob/koda caur API. */
  templateId?: string;
  templateParams?: Omit<AdminWhatsappPrefillParams, "templateId">;
}) {
  const digits = useMemo(() => normalizeWhatsAppPhoneDigits(phone), [phone]);
  const prefillSource: PrefillSource = prefillMessage
    ? { prefillMessage }
    : { templateId, templateParams };

  const onClick = useCallback(() => {
    if (!digits) return;
    const opened = openWindowSyncThen();
    void (async () => {
      let message: string | null = null;
      if ("prefillMessage" in prefillSource) {
        message = prefillSource.prefillMessage;
      } else {
        message = await fetchAdminWhatsappPrefill({
          templateId: prefillSource.templateId,
          ...prefillSource.templateParams,
        });
      }
      if (!message) {
        opened.close();
        return;
      }
      opened.navigate(whatsAppChatUrl(digits, message));
    })();
  }, [digits, prefillSource]);

  if (variant === "labeled") {
    const tel = telHrefForPhone(phone);
    const waTitle = digits ? `Atvērt WhatsApp: ${phone.trim()}` : "Nav derīga tālruņa numura";
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {digits ? (
          <button
            type="button"
            onClick={onClick}
            className={ADMIN_WHATSAPP_LABELED_BTN_CLASS}
            title={waTitle}
            aria-label={waTitle}
          >
            <WhatsAppIcon className="h-[18px] w-[18px]" />
            WhatsApp
          </button>
        ) : (
          <span className={ADMIN_WHATSAPP_LABELED_DISABLED_CLASS} title={waTitle} aria-label={waTitle}>
            <WhatsAppIcon className="h-[18px] w-[18px]" />
            WhatsApp
          </span>
        )}
        {tel ? (
          <a
            href={tel}
            className={ADMIN_CALL_BTN_CLASS}
            title={`Zvanīt: ${phone.trim()}`}
            aria-label={`Zvanīt: ${phone.trim()}`}
          >
            <PhoneIcon className="h-[18px] w-[18px]" />
            Zvanīt
          </a>
        ) : null}
      </div>
    );
  }

  if (variant === "pill") {
    const pillDisabledTitle = "Nav derīga tālruņa numura WhatsApp atvēršanai";
    if (!digits) {
      return (
        <span className={ADMIN_WHATSAPP_PILL_DISABLED_CLASS} title={pillDisabledTitle} aria-label={pillDisabledTitle}>
          WA
        </span>
      );
    }
    const pillTitle = `Atvērt WhatsApp: ${phone.trim()}`;
    return (
      <button
        type="button"
        onClick={onClick}
        className={ADMIN_WHATSAPP_PILL_CLASS}
        title={pillTitle}
        aria-label={pillTitle}
      >
        WA
      </button>
    );
  }

  if (!digits) {
    const disabledTitle = "Nav derīga tālruņa numura WhatsApp atvēršanai";
    return (
      <button
        type="button"
        disabled
        className={`${adminCompactCopyBtnClass} cursor-not-allowed text-slate-400 opacity-50`}
        title={disabledTitle}
        aria-label={disabledTitle}
      >
        <WhatsAppIcon className="h-3.5 w-3.5" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={ADMIN_WHATSAPP_COMPACT_BTN_CLASS}
      title={`Atvērt WhatsApp: ${phone.trim()}`}
      aria-label="Atvērt WhatsApp sarunu ar klientu"
    >
      <WhatsAppIcon className="h-3.5 w-3.5" />
    </button>
  );
}

/** Zaļa kvadrātveida ikona (VIN josla, rail). */
export function AdminWhatsAppIconButton({
  disabled,
  title,
  onClick,
}: {
  disabled?: boolean;
  title: string;
  onClick?: () => void;
}) {
  if (disabled) {
    return (
      <button
        type="button"
        disabled
        className={`${ADMIN_WHATSAPP_ICON_BTN_CLASS} cursor-not-allowed opacity-50`}
        title={title}
        aria-label={title}
      >
        <WhatsAppIcon className="h-4 w-4" />
      </button>
    );
  }
  return (
    <button type="button" onClick={onClick} className={ADMIN_WHATSAPP_ICON_BTN_CLASS} title={title} aria-label={title}>
      <WhatsAppIcon className="h-4 w-4" />
    </button>
  );
}
