import "./admin-route-loading.css";

/**
 * Admin lapas serverī ielādējas līdz vairākām sekundēm. Bez ielādes stāvokļa ekrāns pēc pieskāriena
 * "stāv", lietotājs spiež vēlreiz, un otrā navigācija pārraksta pirmo. Šis parādās uzreiz.
 */
export default function AdminLoading() {
  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] md:px-4 md:pt-3" role="status" aria-live="polite">
      <span className="sr-only">Ielādē…</span>
      <div className="admin-route-loading-bar" aria-hidden />
    </div>
  );
}
