"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IRISS_UNSAVED_CHANGES_CANCEL,
  IRISS_UNSAVED_CHANGES_LEAVE,
  IRISS_UNSAVED_CHANGES_SAVE,
  IRISS_UNSAVED_CHANGES_TITLE,
  irissInternalAdminHref,
} from "@/lib/iriss-unsaved-changes";
import { iosBackStack } from "@/lib/admin-ios-back";
import type { IrissOrderSaveResult } from "@/lib/iriss-order-section-save";

const dialogBtn =
  "inline-flex h-10 min-h-10 items-center justify-center rounded-[10px] border border-[var(--iriss-line)] bg-white px-3 text-[12.5px] font-semibold text-[var(--iriss-ink)] shadow-[0_1px_2px_#0000000d] transition hover:bg-[var(--iriss-surface-2)] disabled:opacity-40";

const dialogBtnPrimary =
  "inline-flex h-10 min-h-10 items-center justify-center rounded-[10px] border border-[var(--iriss-info)] bg-[var(--iriss-info)] px-3 text-[12.5px] font-semibold text-white shadow-[0_1px_2px_#0000000d] transition hover:brightness-105 disabled:opacity-40";

/** Pasūtījuma lapā: cik ilgi izmaiņām jābūt nesaglabātām (autosaglabāšana neizdodas), lai «atpakaļ» jautātu. */
export const IRISS_BACK_GUARD_AFTER_MS = 2500;

export function IrissUnsavedChangesGuard({
  dirty,
  onSave,
  withSubpages = false,
  onLeave,
}: {
  dirty: boolean;
  onSave: () => Promise<IrissOrderSaveResult>;
  /**
   * Lapa ar iOS slāņa apakšlapām (IRISS pasūtījums). Tur katrs burts nedrīkst pievienot vēstures ierakstu, citādi
   * «atpakaļ» no apakšlapas jāspiež divreiz: sargu ieliek tikai pārskatā un tikai, ja saglabāšana kavējas.
   */
  withSubpages?: boolean;
  /** Lietotājs izvēlējās iziet nesaglabājot. */
  onLeave?: () => void;
}) {
  const router = useRouter();
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const dirtySince = useRef(0);
  useEffect(() => {
    dirtySince.current = dirty ? Date.now() : 0;
  }, [dirty]);
  const bypassRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pendingHref = useRef<string | null>(null);
  const pendingBack = useRef(false);

  const leave = useCallback(() => {
    bypassRef.current = true;
    const href = pendingHref.current;
    const back = pendingBack.current;
    pendingHref.current = null;
    pendingBack.current = false;
    setOpen(false);
    if (href) {
      router.push(href);
      return;
    }
    if (back) {
      // Ar apakšlapu sargu: sarga ieraksts un pati lapa ir divi soļi.
      if (withSubpages) window.history.go(-2);
      else router.back();
    }
  }, [router, withSubpages]);

  const confirmSave = useCallback(async () => {
    setBusy(true);
    const result = await onSave();
    setBusy(false);
    if (!result.ok) return;
    leave();
  }, [leave, onSave]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current || bypassRef.current) return;
      e.preventDefault();
      e.returnValue = IRISS_UNSAVED_CHANGES_TITLE;
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!dirtyRef.current || bypassRef.current) return;
      // Tikko rakstīts: izejot redaktors pats nosūta saglabāšanu (un patur rezerves kopiju), jautāt nav vajadzības.
      if (withSubpages && Date.now() - dirtySince.current < IRISS_BACK_GUARD_AFTER_MS) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target;
      if (!(target instanceof Element)) return;
      const a = target.closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = irissInternalAdminHref(a.getAttribute("href") ?? "");
      if (!href) return;
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (href === current) return;
      e.preventDefault();
      e.stopPropagation();
      pendingHref.current = href;
      pendingBack.current = false;
      setOpen(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [withSubpages]);

  useEffect(() => {
    if (!withSubpages) return;
    const onGuard = () => Boolean((window.history.state as { irissUnsaved?: number } | null)?.irissUnsaved);
    if (!dirty) {
      // Saglabāts: sarga ieraksts vairs nav vajadzīgs, «atpakaļ» atkal ir viens solis.
      if (onGuard() && iosBackStack().size() === 0) window.history.back();
      return;
    }
    let armed = false;
    const onPop = (e: PopStateEvent) => {
      if (!armed || !dirtyRef.current || bypassRef.current) return;
      // Aizvērta apakšlapa virs sarga - paliekam lapā.
      if ((e.state as { irissUnsaved?: number } | null)?.irissUnsaved || iosBackStack().size() > 0) return;
      history.pushState({ irissUnsaved: 1 }, "", window.location.href);
      pendingHref.current = null;
      pendingBack.current = true;
      setOpen(true);
    };
    const timer = window.setInterval(() => {
      if (Date.now() - dirtySince.current < IRISS_BACK_GUARD_AFTER_MS || iosBackStack().size() > 0) return;
      window.clearInterval(timer);
      armed = true;
      if (!onGuard()) history.pushState({ irissUnsaved: 1 }, "", window.location.href);
    }, 400);
    window.addEventListener("popstate", onPop);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("popstate", onPop);
    };
  }, [dirty, withSubpages]);

  useEffect(() => {
    if (!dirty || withSubpages) return;
    const onPop = () => {
      if (!dirtyRef.current || bypassRef.current) return;
      history.pushState({ irissUnsaved: 1 }, "", window.location.href);
      pendingHref.current = null;
      pendingBack.current = true;
      setOpen(true);
    };
    history.pushState({ irissUnsaved: 1 }, "", window.location.href);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [dirty, withSubpages]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#0f172a66] p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="iriss-unsaved-title"
        className="w-full max-w-sm rounded-2xl border border-[var(--iriss-line)] bg-white p-4 shadow-xl"
      >
        <p id="iriss-unsaved-title" className="text-[15px] font-semibold text-[var(--iriss-ink)]">
          {IRISS_UNSAVED_CHANGES_TITLE}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button type="button" className={dialogBtnPrimary} disabled={busy} onClick={() => void confirmSave()}>
            {busy ? "Saglabā…" : IRISS_UNSAVED_CHANGES_SAVE}
          </button>
          <button type="button" className={dialogBtn} disabled={busy} onClick={() => (onLeave?.(), leave())}>
            {IRISS_UNSAVED_CHANGES_LEAVE}
          </button>
          <button
            type="button"
            className={dialogBtn}
            disabled={busy}
            onClick={() => {
              pendingHref.current = null;
              pendingBack.current = false;
              setOpen(false);
            }}
          >
            {IRISS_UNSAVED_CHANGES_CANCEL}
          </button>
        </div>
      </div>
    </div>
  );
}
