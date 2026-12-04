import { IrissRouteLoadingBack } from "@/components/admin/IrissRouteLoadingBack";

/**
 * IRISS lapas serverī ielādējas 0,6-6 s. Bez šī ekrāns pēc pieskāriena "stāv", lietotājs spiež vēlreiz,
 * un otrā navigācija pārraksta pirmo (atveras cita sadaļa). Šis skelets parādās uzreiz pēc pieskāriena.
 */
export default function IrissLoading() {
  return (
    <div className="iriss-route-loading px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] md:px-4 md:pt-3" role="status" aria-live="polite">
      <span className="sr-only">Ielādē…</span>
      <div className="iriss-route-loading-bar" aria-hidden />
      <IrissRouteLoadingBack />
    </div>
  );
}
