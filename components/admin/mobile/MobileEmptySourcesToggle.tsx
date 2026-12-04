"use client";

import { useEffect, useState } from "react";
import { countEmptySourceItems, emptySourcesToggleLabel } from "@/lib/admin-mobile-source-groups";

function readStatuses(container: HTMLElement): string[][] {
  return Array.from(container.children).map((child) =>
    Array.from(child.querySelectorAll("[data-source-status]")).map((el) => el.getAttribute("data-source-status") ?? ""),
  );
}

/**
 * Telefonā (02.12, 4): avotu sarakstā «Nav ielasīts» avoti sakļauti vienā rindā, kas atveras ar pieskārienu.
 * Kārtību un slēpšanu dara CSS (`order-sources-glass.css`) pēc konteinera `data-empty-src`.
 */
export function MobileEmptySourcesToggle({ containerId }: { containerId: string }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.setAttribute("data-empty-src", open ? "open" : "closed");
    return () => el.removeAttribute("data-empty-src");
  }, [containerId, open]);

  useEffect(() => {
    const el = document.getElementById(containerId);
    if (!el || typeof MutationObserver === "undefined") return;
    const sync = () => setCount(countEmptySourceItems(readStatuses(el)));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-source-status"] });
    return () => observer.disconnect();
  }, [containerId]);

  if (count === 0) return null;
  return (
    <button
      type="button"
      className="amx-src-empty-toggle"
      aria-expanded={open}
      data-open={open ? "1" : undefined}
      onClick={() => setOpen((v) => !v)}
    >
      <span className="min-w-0 flex-1 text-left">{emptySourcesToggleLabel(count)}</span>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}
