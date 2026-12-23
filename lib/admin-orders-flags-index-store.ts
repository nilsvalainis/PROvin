import "server-only";

import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import { listBlobJsonVersions } from "@/lib/blob-list-versions";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import {
  parseOrderFlagsIndex,
  withoutOrderFlagEntry,
  type OrderFlagsIndexDoc,
} from "@/lib/admin-orders-flags-index-core";

/** {dir|blobPrefix}/orders_flags_index/v1.json — kešs; drīkst pazust vai būt novecojis. */
const REL = "orders_flags_index/v1.json";

function enabled(): { blob: ReturnType<typeof getOrderDraftBlobConfig>; dir: string | null } | null {
  const blob = getOrderDraftBlobConfig();
  const dir = getOrderDraftStorageDir();
  if (blob) return { blob, dir };
  if (dir && process.env.VERCEL !== "1") return { blob: null, dir };
  return null;
}

export async function readOrderFlagsIndex(): Promise<OrderFlagsIndexDoc | null> {
  const st = enabled();
  if (!st) return null;
  try {
    if (st.blob) {
      const res = await get(`${st.blob.prefix}${REL}`, { access: "private", token: st.blob.token, useCache: false });
      if (res?.statusCode === 200 && res.stream) return parseOrderFlagsIndex(JSON.parse(await new Response(res.stream).text()));
      return null;
    }
    return parseOrderFlagsIndex(JSON.parse(await fs.readFile(path.join(st.dir!, REL), "utf8")));
  } catch {
    return null;
  }
}

/** Avota mapes (tās pašas, ko raksta `admin-audit-complete-store`, `admin-audit-result-color-store`, `order-upsell-store`). */
const SOURCE_DIRS = { complete: "audit_complete", color: "audit_result_color", upsell: "order_upsell" } as const;

/** Avota failu versijas visiem pasūtījumiem; `null` = bez Blob (lokāli), tad lasa pa vecam. */
export async function listOrderFlagsSourceFiles(): Promise<Record<keyof typeof SOURCE_DIRS, Map<string, string>> | null> {
  const blob = enabled()?.blob;
  if (!blob) return null;
  const [complete, color, upsell] = await Promise.all(
    [SOURCE_DIRS.complete, SOURCE_DIRS.color, SOURCE_DIRS.upsell].map((d) =>
      listBlobJsonVersions(`${blob.prefix}${d}/`, blob.token),
    ),
  );
  return { complete: complete!, color: color!, upsell: upsell! };
}

export async function writeOrderFlagsIndex(doc: OrderFlagsIndexDoc): Promise<void> {
  const st = enabled();
  if (!st) return;
  const body = JSON.stringify(doc);
  try {
    if (st.blob) {
      await put(`${st.blob.prefix}${REL}`, body, {
        access: "private",
        token: st.blob.token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
    } else {
      const fp = path.join(st.dir!, REL);
      await fs.mkdir(path.dirname(fp), { recursive: true });
      await fs.writeFile(fp, body, "utf8");
    }
  } catch (e) {
    console.warn("[orders-flags-index] write failed", e instanceof Error ? e.message : e);
  }
}

/** Pēc „Izpildīts” / krāsas / upsell maiņas: atjauno ierakstu uz vietas no avota (ar `at`), lai fona raksts ar vecāku nolasījumu to nepārrakstītu. */
export async function invalidateOrderFlags(sessionId: string): Promise<void> {
  try {
    const { refreshOrderFlagEntry } = await import("@/lib/admin-orders-flags");
    await refreshOrderFlagEntry(sessionId);
  } catch {
    try {
      const doc = await readOrderFlagsIndex();
      if (doc?.entries[sessionId]) await writeOrderFlagsIndex(withoutOrderFlagEntry(doc, sessionId));
    } catch {
      /* kešs — nav kritiski */
    }
  }
}
