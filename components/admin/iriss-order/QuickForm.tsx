"use client";

/**
 * Jauns pasūtījums: svarīgākie lauki uzreiz vienā lapā, pārējie aiz rindām. Bez «Trūkst» - vēl nekas nav aizmirsts.
 * To pašu formu rāda arī tūlīt pēc automātiskās izveides (`?jauns=1`), lai rakstīšana neapstājas pusceļā.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Btn, Gh, Grp, IconBtn, LargeTitle, Row, Sheet, TopRow, cx, iosStyles as s } from "@/components/admin/ios/ui";
import { isAdminSaveShortcut, type AdminSaveState } from "@/lib/admin-save-state";
import { AutoFields, BudgetFields, ClientFields, FinancingFields, LinksFields, NeedsFields, NotesFields, TechFields, type IrissOrderFormProps } from "./sections";
import o from "./order.module.css";

const MORE = ["needs", "tech", "finance", "links"] as const;
const MORE_TITLE: Record<(typeof MORE)[number], string> = {
  needs: "Prasības un krāsas",
  tech: "Vairāk tehnisko datu",
  finance: "Finansējums",
  links: "Sludinājumu saites",
};

export function IrissOrderQuickForm({
  form,
  created,
  alerts,
  saveState,
  onSubmit,
  menu,
}: {
  form: IrissOrderFormProps;
  /** Pasūtījums jau saglabāts (automātiski) - poga tikai atver pārskatu. */
  created: boolean;
  alerts?: ReactNode;
  saveState: AdminSaveState;
  onSubmit: () => void;
  menu: ReadonlyArray<{ label: string; onClick: () => void; disabled?: boolean }>;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [menuOpen, setMenuOpen] = useState(false);
  const submit = useRef(onSubmit);
  submit.current = onSubmit;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isAdminSaveShortcut(e)) return;
      e.preventDefault();
      submit.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const f: IrissOrderFormProps = { ...form, missing: undefined };
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const body: Record<(typeof MORE)[number], ReactNode> = {
    needs: <NeedsFields {...f} />,
    tech: <TechFields {...f} part="rest" />,
    finance: <FinancingFields {...f} />,
    links: <LinksFields {...f} />,
  };
  const busy = saveState === "saving";
  return (
    <div className={cx("ios-t", s.page, o.page)} data-ios-page="" data-iriss-order-form={created ? "jauns" : "melnraksts"}>
      <div className={o.wrap}>
        <TopRow back="Pasūtījumi" backHref="/admin/iriss/pasutijumi" status={
            <button type="button" className={cx(o.status, o.statusStrong)} onClick={onSubmit} disabled={busy}>
              {busy ? "Saglabā…" : created ? "Gatavs" : "Izveidot"}
            </button>
          }
          end={<IconBtn icon="more" label="Vairāk" onClick={() => setMenuOpen(true)} />} />
        <LargeTitle>Jauns pasūtījums</LargeTitle>
        {alerts}
        <div className={o.quick}>
          <div>
            <Gh>Klients</Gh>
            <ClientFields {...f} quick />
            <Gh>Auto</Gh>
            <AutoFields {...f} />
            <Gh>Budžets</Gh>
            <BudgetFields {...f} />
          </div>
          <div>
            <Gh>Tehniskie dati</Gh>
            <TechFields {...f} part="main" />
            <Gh>Piezīmes</Gh>
            <NotesFields {...f} />
            {MORE.map((id) => (
              <div key={id}>
                <Grp>
                  <Row tt={MORE_TITLE[id]} val={open.has(id) ? "Paslēpt" : "Pievienot"} onClick={() => toggle(id)} label={MORE_TITLE[id]} data={id} />
                </Grp>
                {open.has(id) ? body[id] : null}
              </div>
            ))}
          </div>
        </div>
        <div className={o.quickEnd}>
          <Btn onClick={onSubmit} disabled={busy}>
            {busy ? "Saglabā…" : saveState === "error" ? "Mēģināt vēlreiz" : created ? "Gatavs" : "Izveidot pasūtījumu"}
          </Btn>
        </div>
      </div>
      <Sheet open={menuOpen} title="Darbības" onClose={() => setMenuOpen(false)}>
        <Grp>
          {menu.map((m) => (
            <Row
              key={m.label}
              tt={m.label}
              disabled={m.disabled}
              onClick={() => {
                setMenuOpen(false);
                m.onClick();
              }}
            />
          ))}
        </Grp>
      </Sheet>
    </div>
  );
}
