"use client";

/**
 * Pasūtījuma «Vairāk» lapa telefonā (22.11 makets v2): visas pārējās esošās darbības sarakstā ar nosaukumiem,
 * sagrupētas (Atskaite / Rīki / Maksas avoti). Bez stāvokļa - darbības nāk no darba vietas.
 * Jaunu darbību (piem. «Klienta saite») pievieno kā vēl vienu `items` ierakstu attiecīgajā grupā.
 */

import { Gh, Grp, Row, Sheet } from "@/components/admin/ios/ui";

export type MobileOrderMoreItem = {
  id: string;
  label: string;
  /** Otrā rinda pelēkā (piem. «LV · EN · RU · DE»). */
  sub?: string;
  onClick?: () => void;
  /** Ārēja saite (jaunā cilnē). */
  href?: string;
  disabled?: boolean;
  hidden?: boolean;
};

export type MobileOrderMoreGroup = { id: string; label: string; items: MobileOrderMoreItem[] };

export function MobileOrderMoreList({ groups, onPicked }: { groups: MobileOrderMoreGroup[]; onPicked?: () => void }) {
  return (
    <div data-mobile-order-more>
      {groups.map((g) => {
        const items = g.items.filter((it) => !it.hidden);
        if (!items.length) return null;
        return (
          <section key={g.id}>
            <Gh>{g.label}</Gh>
            <Grp>
              {items.map((it) => (
                <Row
                  key={it.id}
                  tt={it.label}
                  sb={it.sub}
                  data={it.id}
                  href={it.href}
                  newTab={Boolean(it.href)}
                  disabled={it.disabled || (!it.onClick && !it.href)}
                  // Saite: lapa paliek (atveras jauna cilne); darbība: lapa aizveras un darbība sākas.
                  onClick={() => {
                    onPicked?.();
                    it.onClick?.();
                  }}
                />
              ))}
            </Grp>
          </section>
        );
      })}
    </div>
  );
}

export function MobileOrderMoreSheet({
  open,
  onClose,
  groups,
}: {
  open: boolean;
  onClose: () => void;
  groups: MobileOrderMoreGroup[];
}) {
  return (
    <Sheet open={open} title="Vairāk" onClose={onClose}>
      <MobileOrderMoreList groups={groups} onPicked={onClose} />
    </Sheet>
  );
}
