"use client";

/** Loģistikas galva telefonā (līdz 767 px): virsraksts, meklēšana, viena čipu rinda. Kartes rīki un pārejas zem «···». */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminShellLayout } from "@/components/admin/AdminShellLayoutContext";
import { FilterChips, Gh, Grp, IconBtn, LargeTitle, Row, SearchBox, Sheet, SwitchRow } from "@/components/admin/ios/ui";
import { switchAdminWorkspace } from "@/lib/admin-workspace-cookie";

export type LogistikaPhoneMenuProps = {
  showLabels: boolean;
  onLabels: () => void;
  duplex: boolean;
  onDuplex: () => void;
  onPrint: () => void;
  offerHref: string;
  autoparksHref: string;
  /** Darbiniekiem (bez admina čaulas) otras zonas nav. */
  onPro?: () => void;
};

export function LogistikaPhoneMenu({ showLabels, onLabels, duplex, onDuplex, onPrint, offerHref, autoparksHref, onPro }: LogistikaPhoneMenuProps) {
  return (
    <>
      <Gh>Karte</Gh>
      <Grp>
        <SwitchRow label="Nosaukumi kartē" checked={showLabels} onChange={onLabels} />
        <SwitchRow label="Drukāt abām pusēm" checked={duplex} onChange={onDuplex} />
        <Row tt="Drukāt karti" chv onClick={onPrint} data="drukat" />
      </Grp>
      <Grp>
        {offerHref ? <Row tt="Jauns piedāvājums" chv href={offerHref} data="piedavajums" /> : null}
        {autoparksHref ? <Row tt="Autoparks" chv href={autoparksHref} data="autoparks" /> : null}
        <Row tt="IRISS sākums" chv href="/admin/iriss" data="sakums" />
        {onPro ? <Row tt="Pāriet uz PRO" chv onClick={onPro} data="pro" /> : null}
      </Grp>
    </>
  );
}

export function LogistikaPhoneHead({
  sub,
  query,
  onQuery,
  placeholder,
  chips,
  onAdd,
  ...menu
}: {
  sub: string;
  query: string;
  onQuery: (v: string) => void;
  placeholder: string;
  chips: readonly { id: string; label: string; count?: number; on: boolean; onClick: () => void }[];
  onAdd: () => void;
} & Omit<LogistikaPhoneMenuProps, "onPro">) {
  const router = useRouter();
  const shell = useAdminShellLayout();
  const [open, setOpen] = useState(false);
  return (
    <div className="ios-t iriss-log-phone-head" data-ios-page="">
      <LargeTitle
        sub={sub}
        end={
          <>
            <IconBtn icon="more" label="Vairāk" onClick={() => setOpen(true)} />
            <IconBtn icon="plus" label="Nopirkts" primary onClick={onAdd} />
          </>
        }
      >
        Loģistika
      </LargeTitle>
      <SearchBox value={query} onChange={onQuery} placeholder={placeholder} />
      <FilterChips label="Loģistikas skats" items={chips} />
      <Sheet open={open} title="Vairāk" onClose={() => setOpen(false)}>
        <LogistikaPhoneMenu
          {...menu}
          onPrint={() => {
            setOpen(false);
            // Druka sākas, kad lapa ir aizvērta un ritināšana atslēgta.
            window.setTimeout(menu.onPrint, 250);
          }}
          onPro={shell ? () => router.push(switchAdminWorkspace("pro")) : undefined}
        />
      </Sheet>
    </div>
  );
}
