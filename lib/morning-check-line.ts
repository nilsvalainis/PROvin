/** Rīta e-pasta iekšējo pārbaužu rinda: nosaukums + teksta daļas ar saitēm uz pasūtījumiem (bez klientu datiem). */
export type MorningCheckLink = { label: string; href: string };
export type MorningCheckPart = { text: string; links?: MorningCheckLink[] };
export type MorningCheckLine = { label: string; parts: MorningCheckPart[] };

/** Cik saišu rāda vienā daļā; pārējās - «un vēl N». */
export const MORNING_CHECK_LINKS_MAX = 5;

/** Auto nosaukums saitei: marka/modelis vai VIN pēdējās 6 zīmes. Vārdu, e-pastu un tālruni nelieto. */
export function morningCarLabel(car: { makeModel?: string | null; vin?: string | null } | null | undefined): string {
  const model = (car?.makeModel ?? "").trim();
  if (model) return model;
  const vin = (car?.vin ?? "").trim();
  return vin ? `VIN ...${vin.slice(-6)}` : "Pasūtījums";
}

export function adminOrderHref(id: string): string {
  return `/admin/orders/${encodeURIComponent(id)}`;
}

export function capMorningLinks(links: readonly MorningCheckLink[]): { shown: MorningCheckLink[]; more: number } {
  return { shown: links.slice(0, MORNING_CHECK_LINKS_MAX), more: Math.max(0, links.length - MORNING_CHECK_LINKS_MAX) };
}

/** Teksta versija: saites iekavās aiz auto nosaukuma. */
export function morningCheckLineText(line: MorningCheckLine, origin: string): string {
  const parts = line.parts.map((p) => {
    if (!p.links?.length) return p.text;
    const { shown, more } = capMorningLinks(p.links);
    const cars = shown.map((l) => `${l.label} (${origin}${l.href})`).join(", ");
    return `${p.text}: ${cars}${more ? ` un vēl ${more}` : ""}`;
  });
  return `${line.label}: ${parts.join("; ")}`;
}
