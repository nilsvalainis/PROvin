import Link from "next/link";
import { redirect } from "next/navigation";

import { requireAdminPage } from "@/lib/admin-auth";
import { getAutodnaHumanViewerUrl } from "@/lib/autodna-auto";

export const metadata = { title: "AutoDNA" };
export const dynamic = "force-dynamic";

/**
 * AutoDNA «ieliec ķeksi» (push saite): tikai ielogotam adminam. Ja relejs gaida Turnstile ķeksi - uzreiz uz releja
 * noVNC skatu (īslaicīgs tokens, <= 10 min). Ķeksi liek tikai cilvēks; pirkumu relejs turpina pats.
 */
export default async function AutodnaHumanStepPage() {
  await requireAdminPage();
  const url = await getAutodnaHumanViewerUrl();
  if (url) redirect(url);
  return (
    <div className="amx amx-pg" style={{ fontFamily: "Inter, system-ui, sans-serif", padding: "24px 16px" }}>
      <p style={{ margin: "0 0 16px" }}>AutoDNA šobrīd ķeksi negaida.</p>
      <Link
        href="/admin"
        style={{ display: "inline-block", padding: "10px 18px", border: "1px solid currentColor", borderRadius: 8, textDecoration: "none", color: "inherit" }}
      >
        Uz adminu
      </Link>
    </div>
  );
}
