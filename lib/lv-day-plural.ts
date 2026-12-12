import { formatLvCount } from "@/lib/lv-plural";

/** Latvian day count: 1 diena, 21 diena, 11 dienas, 18 dienas. Nekad „diena(s)”. */
export function formatLvDayCount(n: number): string {
  return formatLvCount(n, "diena", "dienas");
}

export function replaceDienaSPlaceholder(text: string): string {
  return text.replace(/(\d+)\s*diena\(s\)/gi, (_, raw: string) => formatLvDayCount(Number(raw)));
}
