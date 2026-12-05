"use client";

import PublicSegmentRouteError from "@/components/PublicSegmentRouteError";

export default function LocaleSegmentError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <PublicSegmentRouteError reset={reset} />;
}