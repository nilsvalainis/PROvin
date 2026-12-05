"use client";

import AdminSegmentRouteError from "@/components/admin/AdminSegmentRouteError";

export default function IrissAdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <AdminSegmentRouteError reset={reset} />;
}