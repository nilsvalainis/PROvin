import type { ReactNode } from "react";

/**
 * Mazs «i» admin lapās (Nils 02.12): paskaidrojuma teksts nav redzams pastāvīgi, atveras pēc pieskāriena.
 * Bez JS (`<details>`), tāpēc der arī servera lapās; teksts paliek DOM (meklēšana, testi).
 */
export function AdminInfoTip({
  children,
  label = "Paskaidrojums",
  className = "",
  align = "start",
}: {
  children: ReactNode;
  label?: string;
  className?: string;
  /** Kurā pusē atveras teksts: start = pa labi no «i», end = pa kreisi (lapas labajā malā). */
  align?: "start" | "end";
}) {
  return (
    <details className={`admin-info-tip relative inline-block shrink-0 align-middle ${className}`} data-admin-info-tip>
      <summary
        aria-label={label}
        title={label}
        className="am-hit inline-grid h-[18px] w-[18px] cursor-pointer list-none place-items-center rounded-full border border-current text-[11px] font-semibold italic leading-none opacity-50 hover:opacity-90 [&::-webkit-details-marker]:hidden"
      >
        i
      </summary>
      <div
        className={`absolute top-[calc(100%+6px)] z-30 w-[min(18rem,80vw)] rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-[12px] font-normal normal-case leading-snug tracking-normal text-slate-700 shadow-md max-md:fixed max-md:inset-x-4 max-md:top-auto max-md:mt-1.5 max-md:w-auto max-md:text-[13px] ${
          align === "end" ? "right-0" : "left-0"
        }`}
      >
        {children}
      </div>
    </details>
  );
}
