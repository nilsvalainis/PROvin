"use client";

/**
 * Playwright / vizuālais tests: dīlera pasūtījuma telefona bloks ar izdomātiem datiem (bez API, bez prod datiem).
 * Produkcijā slēgts (layout - notFound). Nav izvēlnē.
 */

import { useState } from "react";
import "../../../admin/mobile/glass.css";
import "../../../admin/mobile/order-glass.css";
import { MobileDealerOrderPanelView } from "@/components/admin/mobile/MobileDealerOrderPanel";
import { MobileDealerSignalsRowsView } from "@/components/admin/mobile/MobileDealerSignalsRows";
import { AdminMobileActionDock, AdminMobileTopBar } from "@/components/admin/mobile/AdminMobileChrome";
import { AdminMobileGlassSaveStatus } from "@/components/admin/mobile/AdminMobileGlass";
import { adminIngestFromDealerJob } from "@/lib/admin-mobile-ingest";

const noop = () => undefined;

export default function AdminMobileDealerTestPage() {
  const [signals, setSignals] = useState(2);
  return (
    <div className="admin-m amx-ws px-4 pb-36 pt-4" data-section="pro">
      <div className="-mx-4 -mt-4 mb-2" data-amx-order-head>
        <AdminMobileTopBar
          title="Testa Klients"
          subtitle="JTMRCREV60D032760"
          backHref="/admin/dashboard"
          wrapTitle
          monoSubtitle
          hideWorkspaceSwitch
          trailing={<AdminMobileGlassSaveStatus saved iconOnlyWhenSaved />}
          headerExtra={<span className="text-[13px]">Dīlera dati · 24,99 €</span>}
        />
      </div>
      <MobileDealerOrderPanelView
        ingest={adminIngestFromDealerJob({ status: "done", serviceEventCount: 5 }, false)}
        statusSub="šodien 11:17 · OneAuto"
        sentLabel="Nav nosūtīts"
        records={[
          { date: "09.2025", works: "Mazā apkope", km: "103 435 km" },
          { date: "08.2019", works: "Remonts", km: "62 570 km" },
          { date: "04.2018", works: "Mazā apkope", km: "51 199 km" },
          { date: "03.2017", works: "Apkope", km: "31 050 km" },
        ]}
        aiFields={[
          { key: "service", title: "Servisa vēsture", text: "" },
          { key: "comment", title: "Komentāri", text: "Dīlera datubāzē 2019. gada augustā ar nobraukumu 62 570 km fiksēts ieraksts «Remonts»." }
        ]}
        busy={null}
        pdfDisabled={false}
        sendDisabled={false}
        refundEnabled={true}
        refundLabel="Atgriezt maksājumu"
        rerunEnabled
        rerunLabel="Ielasīt vēlreiz"
        notice={null}
        onPdf={noop}
        onSend={noop}
        onRefund={noop}
        onRerun={noop}
        onShowAllRecords={noop}
        onEditAi={noop}
        afterData={null}
        signals={
          <MobileDealerSignalsRowsView
            signalsCount={signals}
            extraCount={1}
            onOpenSignals={() => setSignals((n) => (n > 0 ? 0 : 2))}
            onOpenExtra={noop}
          />
        }
        checks={<p className="mt-2 px-1 text-[13px]">Pārklājums: vidējs - Toyota</p>}
      />
      {/* Tāpat kā OrderDetailWorkspace dīlera pasūtījumā telefonā: AUDITS Pielikumi sakļauti. */}
      <details className="amx-dealer-pielikumi mt-4" data-mobile-dealer-pielikumi>
        <summary>
          <span className="min-w-0 flex-1">Pielikumi (AUDITS)</span>
          <span className="amx-dealer-pielikumi-sub">faili, AUDITS sūtīšana</span>
        </summary>
        <section className="p-4 text-[13px]">Pielikumu bloks (testa vietturis)</section>
      </details>
      <AdminMobileActionDock
        glass
        actions={[
          { id: "copy", label: "Kopēt VIN", icon: "kopet" },
          { id: "scan", label: "VIN SCAN", icon: "vinParbaude" },
          { id: "pdf", label: "PDF", icon: "pdf" },
          { id: "send", label: "Sūtīt", icon: "sutit", primary: true },
        ]}
        more={noop}
      />
    </div>
  );
}
