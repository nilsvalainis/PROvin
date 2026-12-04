"use client";

import {
  CalendarRange,
  Car,
  FileText,
  List,
  LogOut,
  Map,
  MoreHorizontal,
  Radar,
  ScanLine,
  Tag,
  Wallet,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useHideOnScrollDown } from "@/components/admin/mobile/useHideOnScrollDown";
import {
  IRISS_SECTION_LABELS,
  irissSectionMeta,
  isWaybillOnlyStaff,
  staffNavSections,
  staffTabbarItems,
  type IrissSection,
} from "@/lib/staff-roles";

const SECTION_ICON: Record<IrissSection, LucideIcon> = {
  pasutijumi: Car,
  sludinajumi: List,
  radars: Radar,
  logistika: Map,
  gramatvede: Wallet,
  serviss: Wrench,
  pavadzimes: FileText,
  vin: ScanLine,
  atskaite: CalendarRange,
  ap_pamatdati: Warehouse,
  ap_iegade: Warehouse,
  ap_serviss: Warehouse,
  ap_izdevumi: Warehouse,
  ap_cenu_lapa: Warehouse,
  ap_summas: Warehouse,
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
  return letters.toUpperCase() || "?";
}

export function IrissStaffAppShell({
  name,
  sections,
  autoparksV2Visible = false,
  children,
}: {
  name: string;
  sections: IrissSection[];
  /** Autoparks v2 darbiniekiem ieslēgts (karogs); citādi `ap_*` navigācijā nerāda. */
  autoparksV2Visible?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const home = "/admin/iriss";
  const navSections = staffNavSections(sections, autoparksV2Visible);
  const tabItems = staffTabbarItems(sections, autoparksV2Visible);
  const [moreOpen, setMoreOpen] = useState(false);
  // Variants A: ritinot uz leju josla aiziet (datorā josla ir paslēpta ar md:hidden).
  const dockHidden = useHideOnScrollDown(!moreOpen, pathname);

  // Pāreja uz citu lapu aizver «Vairāk».
  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST", credentials: "include" });
    router.replace("/admin/login");
    router.refresh();
  }

  // Partneris (tikai Pavadzīmes): nekādas navigācijas - Arhīvs un Iziet ir pašā sākumskatā.
  // min-h-dvh (nevis h-dvh): dokuments ritina (admin-ios-theme main overflow-y: visible), tāpēc fons aug līdz ar saturu
  // un garā saraksta apakšā neparādās tumšais body fons (j22).
  if (isWaybillOnlyStaff(sections)) {
    return (
      <div className="iriss-admin-scope flex min-h-dvh flex-col text-[var(--iriss-ink)]">
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</main>
      </div>
    );
  }

  // Telefonā ritina dokuments (admin-ios-theme main overflow-y: visible), tāpēc čaula ir min-h (nevis h-dvh, kas
  // vecākā iOS Safari atstāja joslu ekrāna vidū virs laukiem un zem tās tumšo body fonu); apakšējā josla ir fixed.
  // Datorā (md+) paliek pilna augstuma rinda ar sānu joslu (j69).
  return (
    <div data-iriss-staff-shell="" className="iriss-admin-scope iriss-staff-shell flex flex-col text-[var(--iriss-ink)] md:h-dvh md:flex-row">
      <aside data-iriss-nav="" className="relative hidden w-[220px] shrink-0 flex-col border-r border-[#ececf2] bg-[#F4F6F9] px-3 py-4 md:flex">
        <div className="mb-5 flex items-center gap-2 px-2">
          <span className="text-[15px] font-semibold tracking-tight">IRISS</span>
          <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--iriss-info)]">
            IRISS
          </span>
        </div>
        <div className="mb-4 flex items-center gap-2 px-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#EEF2FF] text-[11px] font-semibold text-[var(--iriss-info)]">
            {initials(name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium" title={name}>
              {name}
            </p>
            <p className="text-[11px] text-[var(--iriss-ink-3)]">
              {navSections.length} {navSections.length === 1 ? "sadaļa" : "sadaļas"}
            </p>
          </div>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1">
          <Link
            href={home}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] font-medium ${
              pathname === home || pathname === `${home}/` ? "bg-[#ececf3] text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-2)] hover:bg-white"
            }`}
          >
            Sākums
          </Link>
          {navSections.map((id) => {
            const href = irissSectionMeta(id).pagePrefixes[0] ?? home;
            const Icon = SECTION_ICON[id];
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={id}
                href={href}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] font-medium ${
                  active ? "bg-[#ececf3] text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-2)] hover:bg-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                {IRISS_SECTION_LABELS[id]}
              </Link>
            );
          })}
          {/* P4 (Nils 20.11): PD saraksts darbiniekam ar Pasūtījumiem (tā pati sadaļas tiesība). */}
          {sections.includes("pasutijumi") ? (
            <Link
              href="/admin/iriss/piedavajumi"
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] font-medium ${
                pathname.startsWith("/admin/iriss/piedavajumi") ? "bg-[#ececf3] text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-2)] hover:bg-white"
              }`}
            >
              <Tag className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
              Piedāvājumi
            </Link>
          ) : null}
        </nav>
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-3 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--iriss-ink)] hover:bg-white"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          Iziet
        </button>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">{children}</main>
        <nav
          data-iriss-staff-tabbar=""
          data-hidden={dockHidden ? "true" : undefined}
          className="iriss-staff-tabbar fixed inset-x-0 bottom-0 z-[30] border-t border-[#ececf2] bg-[#F4F6F9] px-2 pt-1 pb-[max(20px,calc(8px+env(safe-area-inset-bottom)))] md:hidden"
        >
          <div className="mx-auto flex max-w-lg items-stretch gap-0.5">
            {tabItems.map((item) => {
              if (item.kind === "home") {
                const active = pathname === item.href || pathname === `${item.href}/`;
                return (
                  <Link
                    key="home"
                    href={item.href}
                    className={`iriss-staff-tab flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${
                      active ? "bg-[#ececf3] text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-2)]"
                    }`}
                  >
                    <span className="truncate whitespace-nowrap" title={item.label}>
                      {item.label}
                    </span>
                  </Link>
                );
              }
              if (item.kind === "more") {
                const active = item.sections.some((s) => pathname === s.href || pathname.startsWith(`${s.href}/`));
                return (
                  <button
                    key="more"
                    type="button"
                    aria-expanded={moreOpen}
                    aria-controls="iriss-staff-more"
                    onClick={() => setMoreOpen((v) => !v)}
                    className={`iriss-staff-tab flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${
                      active || moreOpen ? "bg-[var(--iriss-surface-3)] text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-2)]"
                    }`}
                  >
                    <MoreHorizontal className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                    {item.label}
                  </button>
                );
              }
              if (item.kind === "logout") {
                return (
                  <button
                    key="logout"
                    type="button"
                    onClick={() => void logout()}
                    className="iriss-staff-tab flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium text-[var(--iriss-ink-2)]"
                  >
                    <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                    {item.label}
                  </button>
                );
              }
              const Icon = SECTION_ICON[item.id];
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`iriss-staff-tab flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${
                    active ? "bg-[#ececf3] text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-2)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                  <span className="max-w-full truncate whitespace-nowrap" title={item.label}>
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
        {moreOpen
          ? tabItems.map((item) =>
              item.kind === "more" ? (
                <div key="more-sheet" className="md:hidden">
                  <button
                    type="button"
                    aria-label="Aizvērt"
                    className="fixed inset-0 z-[31] bg-black/30"
                    onClick={() => setMoreOpen(false)}
                  />
                  <div
                    id="iriss-staff-more"
                    role="menu"
                    className="fixed inset-x-2 bottom-[calc(64px+env(safe-area-inset-bottom))] z-[32] rounded-2xl border border-[var(--iriss-line)] bg-[var(--iriss-surface)] p-2 shadow-[var(--iriss-shadow-2)]"
                  >
                    {item.sections.map((sec) => {
                      const Icon = SECTION_ICON[sec.id];
                      const active = pathname === sec.href || pathname.startsWith(`${sec.href}/`);
                      return (
                        <Link
                          key={sec.id}
                          role="menuitem"
                          href={sec.href}
                          className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-[var(--iriss-ink)] ${active ? "bg-[var(--iriss-surface-2)]" : ""}`}
                        >
                          <Icon className="h-[18px] w-[18px] shrink-0 text-[var(--iriss-ink-2)]" strokeWidth={1.75} aria-hidden />
                          {sec.label}
                        </Link>
                      );
                    })}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void logout()}
                      className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-xl border-t border-[var(--iriss-line)] px-3 text-[15px] font-medium text-[var(--iriss-ink-2)]"
                    >
                      <LogOut className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
                      Iziet
                    </button>
                  </div>
                </div>
              ) : null,
            )
          : null}
      </div>
    </div>
  );
}
