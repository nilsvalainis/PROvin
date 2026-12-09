"use client";

import AdminSegmentRouteError from "@/components/admin/AdminSegmentRouteError";

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <AdminSegmentRouteError reset={reset} />;
}