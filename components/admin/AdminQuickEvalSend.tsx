"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Btn, Gh, Segments, Sheet, StateBox, cx, iosStyles as s } from "@/components/admin/ios/ui";
import { postQuickEval } from "@/components/admin/quick-eval-client";
import { normalizeWhatsAppPhoneDigits, whatsAppChatUrl } from "@/lib/admin-whatsapp-phone";
import type { QuickEvalOffer } from "@/lib/quick-eval-summary";
import q from "./quick-eval.module.css";

type Via = "email" | "whatsapp";
type Preview = { email: string; whatsapp: string };

/**
 * «Sūtīt»: rāda tieši to tekstu, ko saņems klients (renderē serveris no tiem pašiem šabloniem).
 * E-pasts aiziet tikai ar pogu; WhatsApp ziņu operators nosūta pats un tad atzīmē.
 */
export function QuickEvalSend({
  peekId,
  comment,
  offer,
  email,
  phone,
  smtpOk,
  onSent,
  onClose,
}: {
  peekId: string;
  comment: string;
  offer: QuickEvalOffer;
  email: string;
  phone: string;
  smtpOk: boolean;
  onSent: (via: Via) => void;
  onClose: () => void;
}) {
  const [via, setVia] = useState<Via>("email");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [err, setErr] = useState("");
  const digits = normalizeWhatsAppPhoneDigits(phone);

  const load = useCallback(async () => {
    setFailed(false);
    const r = await postQuickEval(peekId, { action: "send_preview", comment, offer });
    const mail = (r?.email as { text?: string } | undefined)?.text;
    if (!mail || typeof r?.whatsapp !== "string") return setFailed(true);
    // Šablona nosacījumu rindas teksta daļā atstāj lieku tukšu rindu; klienta HTML vēstulē tās nav.
    setPreview({ email: mail.replace(/\n{3,}/g, "\n\n"), whatsapp: r.whatsapp });
  }, [peekId, comment, offer]);
  useEffect(() => void load(), [load]);

  async function submit() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setErr("");
    let ok = false;
    if (via === "whatsapp") ok = Boolean(await postQuickEval(peekId, { action: "mark_sent", comment }));
    else {
      ok = await fetch("/api/admin/listing-peek-comment", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: peekId, comment, offer }),
      })
        .then((r) => r.ok)
        .catch(() => false);
    }
    sending.current = false;
    setBusy(false);
    if (ok) onSent(via);
    else setErr(via === "email" ? "E-pastu neizdevās nosūtīt. Mēģini vēlreiz." : "Neizdevās atzīmēt. Mēģini vēlreiz.");
  }

  const text = preview?.[via] ?? "";
  const noMail = via === "email" && !smtpOk;
  return (
    <Sheet
      open
      title="Sūtīt"
      onClose={onClose}
      footer={
        <>
          {err ? (
            <p className={q.err} role="alert">
              {err}
            </p>
          ) : null}
          {/* 25.12: iemesls, kāpēc «Sūtīt e-pastu» neaktīva, - pie pogas, nevis loga apakšā. */}
          {noMail && !err ? <p className={q.err}>E-pasta sūtīšana nav iestatīta.</p> : null}
          {via === "whatsapp" && digits && (!opened || !preview) ? (
            <Btn
              disabled={!preview}
              onClick={() => {
                window.open(whatsAppChatUrl(digits, text), "_blank", "noopener,noreferrer");
                setOpened(true);
              }}
            >
              Atvērt WhatsApp
            </Btn>
          ) : (
            <Btn disabled={busy || !preview || noMail} onClick={() => void submit()}>
              {busy ? "Sūta…" : via === "whatsapp" ? "Atzīmēt kā atbildētu" : "Sūtīt e-pastu"}
            </Btn>
          )}
        </>
      }
    >
      {digits ? (
        <Segments
          label="Kanāls"
          value={via}
          onChange={(v) => {
            setVia(v);
            setErr("");
          }}
          items={[
            { id: "email" as const, label: "E-pasts" },
            { id: "whatsapp" as const, label: "WhatsApp" },
          ]}
        />
      ) : null}
      <Gh>{via === "email" ? email : phone}</Gh>
      {failed ? (
        <StateBox kind="error" title="Neizdevās ielādēt" action={{ label: "Mēģināt vēlreiz", onClick: () => void load() }} />
      ) : preview ? (
        <div className={cx(s.quote, q.quote)} data-qe-preview={via}>
          {text}
        </div>
      ) : (
        <StateBox kind="loading" title="Gatavo tekstu" />
      )}
    </Sheet>
  );
}
