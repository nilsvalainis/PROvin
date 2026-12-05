import { formatIrissListRange } from "@/lib/iriss-list-format-range";

export function irissListBudgetText(budget: string | null | undefined): string {
  const t = (budget ?? "").trim();
  if (!t || t === "\u2014" || t === "\u2013") return "-";
  const range = formatIrissListRange(t, "€");
  if (range) return range;
  const plain = t.replace(/\s|€|eur/gi, "").replace(",", ".");
  if (/^\d+(\.\d+)?$/.test(plain)) {
    const n = Math.round(Number(plain));
    return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} €`;
  }
  return t;
}