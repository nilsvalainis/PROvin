"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import {
  ADMIN_LOGIN_PATH,
  installAdminSessionWatch,
  isAdminSessionExpired,
  setAdminSessionExpired,
  subscribeAdminSession,
} from "@/lib/admin-session-expired";

// Moduļa ielādē, nevis efektā: bērnu komponenšu pirmie izsaukumi notiek pirms šī efekta.
if (typeof window !== "undefined") installAdminSessionWatch(window);

/** Prezentācija atsevišķi, lai to var pārbaudīt bez pārlūka. */
export function AdminSessionExpiredNotice({ onClose }: { onClose?: () => void }) {
  return (
    <div
      role="alert"
      data-admin-session-expired
      className="fixed left-1/2 top-3 z-[120] flex w-[min(560px,calc(100vw-24px))] -translate-x-1/2 items-start gap-3 rounded-lg border border-rose-300 bg-white px-4 py-3 text-[14px] text-slate-900 max-md:top-[calc(12px+env(safe-area-inset-top,0px))]"
    >
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-rose-700">Admin sesija beigusies</p>
        <p className="mt-0.5 text-slate-700">
          Ievadītais šajā lapā paliek, bet vēl nav saglabāts. Pieslēdzies jaunā cilnē, atgriezies šeit un atkārto darbību. Šo lapu nepārlādē.
        </p>
        <a
          href={ADMIN_LOGIN_PATH}
          target="_blank"
          rel="noopener"
          className="mt-2 inline-flex min-h-[44px] items-center rounded-md bg-slate-900 px-4 font-semibold text-white"
        >
          Pieslēgties jaunā cilnē
        </a>
      </div>
      <button type="button" aria-label="Aizvērt" className="min-h-[44px] min-w-[44px] text-slate-500" onClick={onClose}>
        ×
      </button>
    </div>
  );
}

/** Josla visās admin lapās. Pieslēgšanās un uzaicinājuma lapās sesijas nav - tur nerāda. */
export function AdminSessionExpiredBanner() {
  const expired = useSyncExternalStore(subscribeAdminSession, isAdminSessionExpired, () => false);
  const pathname = usePathname() ?? "";
  const visible = expired && !pathname.startsWith(ADMIN_LOGIN_PATH) && !pathname.startsWith("/admin/uzaicinajums");

  useEffect(() => {
    if (!visible) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [visible]);

  return visible ? <AdminSessionExpiredNotice onClose={() => setAdminSessionExpired(false)} /> : null;
}
