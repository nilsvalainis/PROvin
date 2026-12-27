"use client";

/** «···» pasūtījuma rindai: saziņa, kritēriji, meklēšana, posms un retākās darbības. */

import { useRouter } from "next/navigation";
import { Gh, Grp, Row, Sheet, SwitchRow } from "@/components/admin/ios/ui";
import { whatsAppChatUrl } from "@/lib/admin-whatsapp-phone";
import { buildListingPlatformChips } from "@/lib/iriss-listing-links";
import type { IrissOfferListBadge } from "@/lib/iriss-offer-deadline-ui";
import { irissListRowStage, irissListRowStageHint } from "@/lib/iriss-order-stage";
import { isIrissRecordDeleted } from "@/lib/iriss-pasutijumi-audit-fields";
import { irissPhoneTelHref } from "@/lib/iriss-pasutijumi-list-row";
import {
  formatIrissExpiredOfferLabel,
  formatIrissListClientLine,
  formatIrissListLinksLabel,
  formatIrissListNextStep,
  irissListBudgetText,
  irissListCriteriaRows,
  irissListMailtoHref,
  irissListShowCallAction,
  irissPhoneWhatsAppDigits,
} from "@/lib/iriss-pasutijumi-list-view";
import { IRISS_ORDER_STAGES, IRISS_ORDER_STAGE_LV, IRISS_ORDER_STAGE_SEARCH_LV, isIrissPasutijumsSearchOn, type IrissOrderStage, type IrissPasutijumsListRow } from "@/lib/iriss-pasutijumi-types";

type ActionsProps = {
  row: IrissPasutijumsListRow;
  newHits: number;
  offerBadge: IrissOfferListBadge | null;
  phone: boolean;
  busy: boolean;
  onClose: () => void;
  onPin: (id: string) => void;
  onAskDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onSetStatus: (id: string, stage: IrissOrderStage) => void;
  onSetSearch: (id: string, on: boolean) => void;
};

export function IrissPasutijumiActionsSheet(props: ActionsProps) {
  return (
    <Sheet open title={props.row.brandModel === "-" ? "Pasūtījums" : props.row.brandModel} onClose={props.onClose}>
      <IrissPasutijumiActions {...props} />
    </Sheet>
  );
}

export function IrissPasutijumiActions({
  row,
  newHits,
  offerBadge,
  phone,
  busy,
  onClose,
  onPin,
  onAskDelete,
  onRestore,
  onSetStatus,
  onSetSearch,
}: ActionsProps) {
  const router = useRouter();
  const href = `/admin/iriss/pasutijumi/${encodeURIComponent(row.id)}`;
  const deleted = isIrissRecordDeleted(row);
  const stage = irissListRowStage(row);
  const client = formatIrissListClientLine(row);
  const tel = irissListShowCallAction(phone) ? irissPhoneTelHref(row.phone) : null;
  const wa = irissPhoneWhatsAppDigits(row.phone);
  const mail = irissListMailtoHref(row.email ?? "");
  const budget = irissListBudgetText(row.totalBudget);
  const criteria = [...(budget === "-" ? [] : [{ label: "Budžets", value: budget }]), ...irissListCriteriaRows(row), ...(row.powerKwLabel ? [{ label: "Jauda", value: row.powerKwLabel }] : [])];
  const offer = offerBadge?.label ?? (row.hasExpiredOffer ? formatIrissExpiredOfferLabel(row.latestOfferValidUntil).replace(/^Piedāvājums b/, "B") : "");
  const next = newHits > 0 ? "" : formatIrissListNextStep(row, newHits);
  const links = buildListingPlatformChips({
    listingLinkMobile: row.listingLinkMobile,
    listingLinkAutobid: row.listingLinkAutobid,
    listingLinkOpenline: row.listingLinkOpenline,
    listingLinkAuto1: row.listingLinkAuto1,
    listingLinkEcarstrade: row.listingLinkEcarstrade,
    listingLinksOther: row.listingLinksOther,
    totalBudget: row.totalBudget,
    brandModel: row.brandModel,
  });
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <>
      <Grp>
        <Row tt="Atvērt pasūtījumu" sb={client.name === "-" ? undefined : client.name} act chv onClick={() => router.push(href)} />
        {newHits > 0 ? <Row tt="Jaunie sludinājumi" val={newHits} chv onClick={() => router.push(`${href}?room=search`)} data="jaunie" /> : null}
        {next ? <Row tt="Nākamais" val={next} /> : null}
        {offer ? <Row tt="Piedāvājums" val={offer} /> : null}
        {tel ? <Row tt="Zvanīt" val={client.phone} href={tel} /> : null}
        {wa ? <Row tt="WhatsApp" val={tel ? undefined : client.phone} href={whatsAppChatUrl(wa)} newTab /> : null}
        {mail ? <Row tt="E-pasts" sb={(row.email ?? "").trim()} href={mail} /> : null}
      </Grp>
      <Gh>Kritēriji</Gh>
      <Grp>
        {criteria.length ? criteria.map((c) => <Row key={c.label} tt={c.label} val={c.value} />) : <Row tt="Kritēriji nav aizpildīti" />}
      </Grp>
      {deleted ? null : (
        <>
          <Gh>Posms</Gh>
          <Grp>
            {IRISS_ORDER_STAGES.map((st) => (
              <Row
                key={st}
                tt={IRISS_ORDER_STAGE_LV[st]}
                sb={st === stage ? irissListRowStageHint(row) : undefined}
                val={IRISS_ORDER_STAGE_SEARCH_LV[st]}
                ck={st === stage}
                disabled={busy}
                onClick={then(() => onSetStatus(row.id, st))}
                data={`posms-${st}`}
              />
            ))}
          </Grp>
          <Grp>
            <SwitchRow label="Meklēt jaunus sludinājumus" checked={isIrissPasutijumsSearchOn(row)} onChange={(on) => (busy ? undefined : onSetSearch(row.id, on))} />
          </Grp>
        </>
      )}
      <Grp>
        <Row tt={row.pinnedAt ? "Noņemt piespraušanu" : "Piespraust"} onClick={then(() => onPin(row.id))} />
        {links.length ? <Row tt="Atvērt visas saites" val={formatIrissListLinksLabel(links.length)} onClick={() => links.forEach((c) => window.open(c.href, "_blank", "noopener,noreferrer"))} /> : null}
        {deleted ? <Row tt="Atjaunot" onClick={then(() => onRestore(row.id))} /> : <Row tt="Dzēst" onClick={then(() => onAskDelete(row.id))} />}
      </Grp>
    </>
  );
}
