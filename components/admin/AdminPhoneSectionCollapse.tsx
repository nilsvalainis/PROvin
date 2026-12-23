"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useInsideIosSub, useIosSubpages } from "@/components/admin/ios/subpages";
import { useAdminIsPhone } from "@/lib/use-admin-is-phone";
import { adminUiOpenKey, readAdminUiOpen, writeAdminUiOpen } from "@/lib/admin-ui-open-memory";

/**
 * Telefonā arī lielās pasūtījuma sadaļas (Sludinājuma analīze, Kopsavilkums) var saklāt kā avotu kartītes.
 * 23.11 (Nils): atverot pasūtījumu sadaļas sakļautas; atvērtā paliek tikai, kamēr lapa atvērta. Datorā nekas nemainās.
 */
export function AdminPhoneSectionCollapse({
  sessionId,
  sectionId,
  header,
  children,
}: {
  sessionId: string;
  sectionId: string;
  header: ReactNode;
  children: ReactNode;
}) {
  const phone = useAdminIsPhone();
  const memKey = adminUiOpenKey(sessionId, `phone-section:${sectionId}`);
  const [collapsed, setCollapsed] = useState(() => readAdminUiOpen(memKey) ?? true);

  // Cits pasūtījums tajā pašā lapā - tā paša pasūtījuma atmiņa vai sakļauts (24.11: pēc FLASH MAX nesakļaut).
  useEffect(() => {
    setCollapsed(readAdminUiOpen(memKey) ?? true);
  }, [memKey]);

  function toggle() {
    setCollapsed((c) => {
      writeAdminUiOpen(memKey, !c);
      return !c;
    });
  }

  const inSub = useInsideIosSub();
  const [everShown, setEverShown] = useState(false);
  const subActive = inSub?.active ?? false;
  useEffect(() => {
    if (subActive) setEverShown(true);
  }, [subActive]);
  const { enabled: subpages } = useIosSubpages();
  // Sadaļa pati sadalīta apakšlapās (Kopsavilkums) - virsrakstu un sakļaušanu te nevajag.
  if (subpages && !inSub) return <>{children}</>;
  if (inSub) {
    return (
      <>
        <div data-ios-block-head="">{header}</div>
        {subActive || everShown ? children : null}
      </>
    );
  }

  if (!phone) {
    return (
      <>
        {header}
        {children}
      </>
    );
  }
  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={!collapsed}
        className="flex min-h-11 cursor-pointer select-none items-center gap-2"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a, button, input, textarea, select, label")) return;
          toggle();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        }}
      >
        <div className="min-w-0 flex-1">{header}</div>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`shrink-0 text-slate-500 transition-transform ${collapsed ? "-rotate-90" : ""}`}
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
      {collapsed ? null : children}
    </>
  );
}
