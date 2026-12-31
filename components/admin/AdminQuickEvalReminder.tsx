"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Btn, Gh, Sheet, StateBox, cx, iosStyles as s } from "@/components/admin/ios/ui";
import { postQuickEval } from "@/components/admin/quick-eval-client";
import { LISTING_PEEK_REMINDER_DEFAULT_TEXT, LISTING_PEEK_REMINDER_MAX_LEN, listingPeekReminderIssues, listingPeekReminderUnsendable } from "@/lib/listing-peek-reminder";
import q from "./quick-eval.module.css";

/**
 * Vienreizējs atgādinājums klientam pēc 3 dienām. Teksts rediģējams, priekšskatā redzams tieši tas, kas aiziet;
 * e-pasts aiziet tikai ar pogu. Nekādas automātiskas sūtīšanas.
 */
export function QuickEvalReminder({ peekId, email, smtpOk, onSent, onClose }: { peekId: string; email: string; smtpOk: boolean; onSent: () => void; onClose: () => void }) {
  const [text, setText] = useState(LISTING_PEEK_REMINDER_DEFAULT_TEXT);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const sending = useRef(false);
  const unsendable = listingPeekReminderUnsendable(text);
  const warn = !unsendable && listingPeekReminderIssues(text).length > 0;

  const load = useCallback(async (value: string) => {
    if (listingPeekReminderUnsendable(value)) return setPreview(null);
    const r = await postQuickEval(peekId, { action: "reminder_preview", comment: value });
    const mail = (r?.email as { text?: string } | undefined)?.text;
    setPreview(mail ? mail.replace(/\n{3,}/g, "\n\n") : null);
  }, [peekId]);
  useEffect(() => {
    const t = window.setTimeout(() => void load(text), 400);
    return () => window.clearTimeout(t);
  }, [text, load]);

  async function submit() {
    if (sending.current || unsendable) return;
    sending.current = true;
    setBusy(true);
    setErr("");
    const ok = Boolean(await postQuickEval(peekId, { action: "reminder_send", comment: text }));
    sending.current = false;
    setBusy(false);
    if (ok) onSent();
    else setErr("Neizdevās nosūtīt. Atgādinājums varēja jau būt nosūtīts - atjauno lapu.");
  }

  return (
    <Sheet
      open
      title="Atgādināt"
      onClose={onClose}
      footer={
        <>
          {err ? (
            <p className={q.err} role="alert">
              {err}
            </p>
          ) : null}
          <Btn disabled={busy || unsendable || !smtpOk || !preview} onClick={() => void submit()}>
            {busy ? "Sūta…" : "Sūtīt atgādinājumu"}
          </Btn>
        </>
      }
    >
      <Gh>{email}</Gh>
      <textarea
        className={q.reminderText}
        value={text}
        maxLength={LISTING_PEEK_REMINDER_MAX_LEN}
        aria-label="Atgādinājuma teksts"
        onChange={(e) => setText(e.target.value)}
      />
      {unsendable ? <p className={q.err}>Teksts ir tukšs vai par garu.</p> : null}
      {warn ? <p className={q.issue} role="status">Tekstā ir termiņš, summa, nobraukums, datums vai avota nosaukums.</p> : null}
      {!smtpOk ? <p className={q.err}>E-pasta sūtīšana nav iestatīta.</p> : null}
      {preview ? (
        <div className={cx(s.quote, q.quote)} data-qe-preview="reminder">
          {preview}
        </div>
      ) : issues.length ? null : (
        <StateBox kind="loading" title="Gatavo tekstu" />
      )}
    </Sheet>
  );
}
