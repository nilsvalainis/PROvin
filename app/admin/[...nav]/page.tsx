import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/** Nezināma admin adrese: latviskā `not-found.tsx`, nevis Next angļu noklusējums (tas sakņu izkārtojumu nelieto). */
export default async function AdminUnknownPage(): Promise<never> {
  await requireAdminPage();
  notFound();
}
