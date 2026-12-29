"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Segments } from "@/components/admin/ios/ui";

type Counts = { activeCount?: number; openCount?: number };

/** Cilnes sarakstu augšā telefonā: Pasūtījumi, Ātrie, IRISS. Skaitļi no kopīgā žetonu pieprasījuma. */
export function AdminProSegments({ value, orders, fast }: { value: "orders" | "fast"; orders?: number; fast?: number }) {
  const router = useRouter();
  const [counts, setCounts] = useState<Counts>({});
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/badges", { credentials: "include" })
      .then((r) => (r.ok ? (r.json() as Promise<Counts>) : null))
      .then((j) => alive && j && setCounts(j))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return (
    <Segments
      label="Saraksti"
      value={value}
      items={[
        { id: "orders" as const, label: "Pasūtījumi", count: orders ?? counts.activeCount },
        { id: "fast" as const, label: "Ātrie", count: fast ?? counts.openCount },
        { id: "iriss" as const, label: "IRISS" },
      ]}
      onChange={(id) => {
        if (id !== value) router.push(id === "iriss" ? "/admin/iriss" : id === "fast" ? "/admin/atras-vertesanas" : "/admin/dashboard");
      }}
    />
  );
}
