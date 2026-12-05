"use client";

import { useAdminDashboardOrderSearchQuery } from "@/hooks/useAdminDashboardOrderSearchQuery";

/**
 * PRO pasūtījumu meklēšana (VIN, marka/modelis, e-pasts, vārds) + kārtošana - servera pusē caur URL (?q=&sort=).
 * Galddatorā rīkjoslā; telefona meklēšana ir `AdminOrdersTable` mobilajā joslā.
 */
export function AdminOrdersSearchBar() {
  const { q, setQ, sort, pending, replaceHref } = useAdminDashboardOrderSearchQuery();

  return (
    <div className={`hidden min-w-0 flex-1 items-center gap-1.5 md:flex ${pending ? "opacity-60" : ""}`}>
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Meklēt pasūtījumus"
        placeholder="Meklēt VIN, klientu"
        className="h-11 min-w-0 flex-1 rounded-lg border border-[#d2d2d7] bg-white px-3 text-[16px] text-[#1d1d1f] focus:border-[#1d1d1f] focus:outline-none md:h-8 md:min-w-[6.5rem] md:text-[13px]"
      />
      <select
        value={sort}
        onChange={(e) => replaceHref({ sort: e.target.value === "oldest" ? "oldest" : "newest" })}
        aria-label="Kārtot"
        className="h-11 rounded-lg border border-[#d2d2d7] bg-white px-2 text-[14px] text-[#1d1d1f] md:h-8 md:text-[12px]"
      >
        <option value="newest">Jaunākie</option>
        <option value="oldest">Vecākie</option>
      </select>
    </div>
  );
}