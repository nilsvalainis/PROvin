import "@/components/iriss-piedavajumi/piedavajumi.css";
import { notFound } from "next/navigation";
import { PiedavajumsDetail } from "@/components/admin/iriss-piedavajumi/PiedavajumsDetail";
import { readAutoparksState } from "@/lib/iriss-autoparks-store";
import { irissPdClientOptions } from "@/lib/iriss-piedavajumi";
import { irissPdAutoparksCarId } from "@/lib/iriss-piedavajumi-approve";
import { irissPdForViewer, irissPdViewerCanEdit, irissPdViewerFromActor } from "@/lib/iriss-piedavajumi-staff";
import { readIrissPdForMetadata } from "@/lib/admin-detail-page-reads";
import { readIrissPdFresh } from "@/lib/iriss-piedavajumi-store";
import { isSafeIrissPdId } from "@/lib/iriss-piedavajumi-types";
import { isIrissPasutijumiStoreEnabled, listIrissPasutijumi } from "@/lib/iriss-pasutijumi-store";
import { requireIrissSectionPage } from "@/lib/staff-auth";
import { adminIrissPdDetailTitle, adminTitleIriss } from "@/lib/admin-page-titles";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams?: Promise<{ note?: string }> };

export async function generateMetadata({ params }: Props) {
  await requireIrissSectionPage("pasutijumi");
  const { id } = await params;
  if (!isSafeIrissPdId(id)) return { title: adminTitleIriss("Piedāvājums") };
  const rec = await readIrissPdForMetadata(id).catch(() => null);
  if (!rec) return { title: adminTitleIriss("Piedāvājums") };
  return { title: adminIrissPdDetailTitle(rec.number) };
}

/**
 * P4 (Nils 20.11): viena PD forma visiem. Darbinieks (Pasūtījumi) redz PVN režīmu un «Klientam kopā», bet ne
 * iekšējās summas, avotu un piezīmes (maskēts jau serverī); citu veidotos PD - tikai lasīšanai.
 */
export default async function IrissPiedavajumsPage({ params, searchParams }: Props) {
  const viewer = irissPdViewerFromActor(await requireIrissSectionPage("pasutijumi"));
  const { id } = await params;
  if (!isSafeIrissPdId(id)) notFound();
  const nowMs = Date.now();
  const rec = await readIrissPdFresh(id, nowMs);
  if (!rec) notFound();
  const orders = isIrissPasutijumiStoreEnabled() ? await listIrissPasutijumi().catch(() => []) : [];
  const sp = (await searchParams) ?? {};
  // Audits 20.11: Autoparka auto pašreizējais statuss (brīdinājums, ja jau «Rezervēts»/«Pārdots»).
  const carId = irissPdAutoparksCarId(rec.sourceRef);
  const sourceCarStatus = carId
    ? await readAutoparksState()
        .then((st) => st.cars.find((c) => c.id === carId)?.status ?? "")
        .catch(() => "")
    : "";
  return (
    <PiedavajumsDetail
      initial={irissPdForViewer(rec, viewer)}
      clientOptions={irissPdClientOptions(orders)}
      note={typeof sp.note === "string" ? sp.note.slice(0, 300) : ""}
      staff={viewer.kind === "staff"}
      readOnly={!irissPdViewerCanEdit(rec, viewer)}
      sourceCarStatus={sourceCarStatus}
    />
  );
}
