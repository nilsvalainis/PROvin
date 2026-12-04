"use client";

/**
 * Playwright / vizuālais tests: PRO pasūtījumu saraksts telefonā ar izdomātiem datiem (bez API, bez prod datiem).
 * Produkcijā slēgts (layout - notFound). Nav izvēlnē.
 */

import { Suspense } from "react";
import "../../../admin/admin-pro-order-theme.css";
import "../../../admin/mobile/glass.css";
import "../../../admin/mobile/order-glass.css";
import "../../../admin/mobile/order-colors.css";
import "../../../admin/mobile/pro-today.css";
import "../../../admin/mobile/pages-glass-2.css";
import "../../../admin/mobile/pages-glass.css";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminOrdersTable, type AdminOrdersTableRow } from "@/components/admin/AdminOrdersTable";
import { adminIngestFromDealerJob } from "@/lib/admin-mobile-ingest";

const now = Math.floor(Date.now() / 1000);
const base = { currency: "eur", paymentStatus: "paid", customerPhone: "+37120000000", invoicePdfUrl: null } as const;

const ROWS: AdminOrdersTableRow[] = [
  { ...base, id: "t1", created: now - 3600 * 2, amountTotal: 9999, customerName: "Testa Klients", customerEmail: "a@example.com", vin: "YS3FD5AD6B1Z00145", makeModel: "SAAB 9-3", checkoutLine: "audit", ingest: { state: "running", label: "Ielasa…", source: "vin_scan" } },
  { ...base, id: "t2", created: now - 3600 * 26, amountTotal: 2499, customerName: "Anna Testa", customerEmail: "b@example.com", vin: "JTMRCREV60DZ00031", makeModel: null, checkoutLine: "dealer", ingest: adminIngestFromDealerJob({ status: "done", serviceEventCount: 5 }, false) },
  { ...base, id: "t3", created: now - 3600 * 40, amountTotal: 2499, customerName: "Jānis Testa", customerEmail: "c@example.com", vin: "WBAUX31040AZ00128", makeModel: "BMW 320", checkoutLine: "dealer", ingest: adminIngestFromDealerJob({ status: "done", serviceEventCount: 19 }, true) },
  { ...base, id: "t4", created: now - 3600 * 51, amountTotal: 6999, customerName: "SIA Tests", customerEmail: "d@example.com", vin: "WVGZZZCRZND003586", makeModel: "VW TOUAREG", ingest: { state: "done", label: "Ielasīts · 3", source: "vin_scan", count: 3 } },
  { ...base, id: "t5", created: now - 86400 * 36, amountTotal: 9999, customerName: "Ilgs Klienta Vārds Uzvārds", customerEmail: "e@example.com", vin: "7A81G1E0794001421", makeModel: null, ingest: { state: "error", label: "Kļūda", source: "vin_scan" } },
];

export default function AdminMobileOrdersTestPage() {
  return (
    <AdminShell workspace="pro">
      <Suspense fallback={null}>
        <AdminOrdersTable orders={ROWS} showUnpaidViewSwitch />
      </Suspense>
    </AdminShell>
  );
}
