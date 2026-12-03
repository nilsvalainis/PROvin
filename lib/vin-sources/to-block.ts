/**
 * Avota ielādes rezultāts → admin avotu bloka stāvoklis (kopīgs serverim un UI).
 */
import {
  emptyVinRegistryBlock,
  repairVinRegistryBlock,
  sortVinRegistryMileage,
  sortVinRegistryTimeline,
  type VinRegistryBlockState,
} from "@/lib/admin-source-blocks";
import { withVinRegistryAutoFingerprint } from "@/lib/vin-sources/registry-block-refresh";
import { capitalizeRegistryEvent } from "@/lib/vin-sources/translate-lv";
import type { VinSourceFetchResult } from "@/lib/vin-sources/types";

export function vinSourceResultToBlock(result: VinSourceFetchResult): VinRegistryBlockState {
  const empty = emptyVinRegistryBlock();

  const mileage = sortVinRegistryMileage(
    result.mileage.map((r) => ({
      date: r.date,
      odometer: r.odometer,
      country: r.country,
      origin: r.origin ?? "",
    })),
  );
  const incidents = result.incidents.map((r) => ({
    date: r.date,
    amount: r.amount,
    country: r.country,
    note: r.note ?? "",
  }));
  const timeline = sortVinRegistryTimeline(
    (result.timeline ?? []).map((r) => ({
      date: r.date,
      odometer: r.odometer ?? "",
      country: r.country,
      event: capitalizeRegistryEvent(r.event),
    })),
  );

  // 03.12: nospiedumi - vēlāk «Pārskenēt» atšķir operatora labotos laukus no automātikas ierakstītajiem.
  return withVinRegistryAutoFingerprint(repairVinRegistryBlock({
    ...empty,
    mileage: mileage.length > 0 ? mileage : empty.mileage,
    incidents: incidents.length > 0 ? incidents : empty.incidents,
    timeline: timeline.length > 0 ? timeline : empty.timeline,
    ownersSummary: result.ownersSummary,
    statusRecords: result.statusRecords,
    rawUnprocessedData: result.raw,
    autoNotes: result.notes.map((n) => n.trim()).filter(Boolean).join("\n"),
    comments: "",
    aiContextRaw: "",
    fetchedAt: result.fetchedAt,
    fetchMessage: result.message,
  }));
}
