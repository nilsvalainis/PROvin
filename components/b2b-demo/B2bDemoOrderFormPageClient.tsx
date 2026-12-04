"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { B2bDemoLazyLoading } from "@/components/b2b-demo/B2bDemoLazyLoading";
import type { B2bDemoOrderForm } from "@/components/b2b-demo/B2bDemoOrderForm";

const B2bDemoOrderFormLazy = dynamic(
  () => import("@/components/b2b-demo/B2bDemoOrderForm").then((m) => m.B2bDemoOrderForm),
  { ssr: false, loading: () => <B2bDemoLazyLoading /> },
);

export type B2bDemoOrderFormPageClientProps = ComponentProps<typeof B2bDemoOrderForm>;

export function B2bDemoOrderFormPageClient(props: B2bDemoOrderFormPageClientProps) {
  return <B2bDemoOrderFormLazy {...props} />;
}