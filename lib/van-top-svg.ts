/**
 * Furgona siluets no augšas (Nila «jā» 03.12, variants B «Vidējais furgons») - tajā pašā 180x270 rāmī un sudraba
 * stilā kā `damage-car-top.jpg`, tāpēc bojājumu zonas der bez pārzīmēšanas. Lieto visiem furgoniem
 * (N1/N2, «furgons», «van», «Kastenwagen», Vito/Sprinter/Transporter u.c.).
 * Data-URI, lai strādā arī about:blank drukā. Kopija: public/brand/damage-van-top.svg.
 */
import { damageCarTopDataUri, damageCarTopTransparentDataUri } from "@/lib/damage-car-top-uri";
import type { ThecarapiAdminRecord } from "@/lib/vin-scan/thecarapi-fields";

export const DAMAGE_VAN_TOP_SVG = `<svg viewBox="0 0 180 270" width="180" height="270" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Vidējais furgons no augšas"><defs> <linearGradient id="bxv" x1="0" x2="1" y1="0" y2="0"> <stop offset="0" stop-color="#7E8387"/><stop offset=".05" stop-color="#A7ABAF"/><stop offset=".16" stop-color="#C8CBCE"/> <stop offset=".5" stop-color="#DFE1E3"/><stop offset=".84" stop-color="#C8CBCE"/><stop offset=".95" stop-color="#A7ABAF"/><stop offset="1" stop-color="#7E8387"/></linearGradient> <linearGradient id="rfv" x1="0" x2="1" y1="0" y2="0"> <stop offset="0" stop-color="#C2C5C8"/><stop offset=".18" stop-color="#D6D8DA"/><stop offset=".5" stop-color="#E6E7E8"/><stop offset=".82" stop-color="#D6D8DA"/><stop offset="1" stop-color="#C2C5C8"/></linearGradient> <linearGradient id="hdv" x1="0" x2="0" y1="0" y2="1"> <stop offset="0" stop-color="#B3B7BB"/><stop offset=".35" stop-color="#D6D9DB"/><stop offset="1" stop-color="#E3E5E7"/></linearGradient> <linearGradient id="glv" x1="0" x2="0" y1="0" y2="1"> <stop offset="0" stop-color="#4B525A"/><stop offset=".55" stop-color="#2E343A"/><stop offset="1" stop-color="#1F2328"/></linearGradient> <linearGradient id="gsv" x1="0" x2="1" y1="0" y2="1"> <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff" stop-opacity=".16"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient> <linearGradient id="bpv" x1="0" x2="1" y1="0" y2="0"> <stop offset="0" stop-color="#2A2D31"/><stop offset=".5" stop-color="#4A4E53"/><stop offset="1" stop-color="#2A2D31"/></linearGradient> </defs> <rect width="180" height="270" fill="#fff"/> <path d="M40 66 L31 68 Q24 70 24 76 Q25 80 29 80 L40 76 Z" fill="#B9BDC1" stroke="#878C91" stroke-width=".6"/> <path d="M26 71 L27 78" stroke="#2F3337" stroke-width="1.4" stroke-linecap="round"/> <path d="M140 66 L149 68 Q156 70 156 76 Q155 80 151 80 L140 76 Z" fill="#B9BDC1" stroke="#878C91" stroke-width=".6"/> <path d="M154 71 L153 78" stroke="#2F3337" stroke-width="1.4" stroke-linecap="round"/> <path d="M51 13 Q90 4 129 13 Q140 18 142 40 L142 250 Q142 258 134 259 L46 259 Q38 258 38 250 L38 40 Q40 18 51 13 Z" fill="url(#bxv)" stroke="#878C91" stroke-width=".7"/> <path d="M47 17 Q90 7 133 17 Q138 28 138 58 Q90 53 42 58 Q42 28 47 17 Z" fill="url(#hdv)"/> <path d="M65 13 Q61 36 60 56" fill="none" stroke="#B4B8BD" stroke-width=".7"/> <path d="M115 13 Q119 36 120 56" fill="none" stroke="#B4B8BD" stroke-width=".7"/> <path d="M68 9.5 Q90 5 112 9.5" fill="none" stroke="#9FA4A9" stroke-width=".6"/> <path d="M42 26 Q44 17 53 13 L55 19 Q48 22 45 33 Z" fill="#DDE3E8" stroke="#9AA1A8" stroke-width=".5"/> <path d="M138 26 Q136 17 127 13 L125 19 Q132 22 135 33 Z" fill="#DDE3E8" stroke="#9AA1A8" stroke-width=".5"/> <path d="M43 59 Q90 54 137 59 L134 100 Q90 97 46 100 Z" fill="url(#glv)"/> <path d="M43 59 Q90 54 137 59 L134 100 Q90 97 46 100 Z" fill="url(#gsv)"/> <path d="M39.2 62 L42.5 62 L44 100 L39.2 102 Z" fill="#2E3439"/> <path d="M140.8 62 L137.5 62 L136 100 L140.8 102 Z" fill="#2E3439"/> <path d="M44 101 Q90 98 136 101 L136 250 Q136 253 132 253 L48 253 Q44 253 44 250 Z" fill="url(#rfv)" stroke="#C3C7CB" stroke-width=".6"/> <path d="M44 101 Q90 98 136 101" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity=".9"/> <line x1="51" y1="110" x2="51" y2="246" stroke="#D3D6D9" stroke-width=".6"/> <line x1="129" y1="110" x2="129" y2="246" stroke="#D3D6D9" stroke-width=".6"/> <line x1="140.4" y1="140" x2="140.4" y2="200" stroke="#5E6368" stroke-width="1.3" stroke-linecap="round"/> <line x1="39.6" y1="102" x2="39.6" y2="250" stroke="#9DA2A7" stroke-width=".5"/> <rect x="48" y="250" width="84" height="4" rx="2" fill="#41464B"/> <rect x="37.6" y="228" width="2.6" height="25" rx="1" fill="#B3261E"/> <rect x="139.8" y="228" width="2.6" height="25" rx="1" fill="#B3261E"/> <path d="M42 259 L138 259 L136 264 Q90 266 44 264 Z" fill="url(#bpv)"/> </svg>`;

export const DAMAGE_VAN_TOP_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(DAMAGE_VAN_TOP_SVG)}`;

/** Bez vienkārša «van»: AUTO1 tā sauc arī vienasapjoma auto (BMW 2er Active Tourer), tas nav furgons. */
const VAN_WORD_RE =
  /\b(furgon\w*|panel ?van|cargo ?van|delivery ?van|kastenwagen|kasten|lieferwagen|fourgon|фургон)\b/i;
const VAN_MODEL_RE =
  /\b(vito|viano|sprinter|citan|transporter|caravelle|multivan|crafter|transit(?! connect)|transit custom|tourneo custom|vivaro|movano|trafic|master|ducato|boxer|jumper|jumpy|expert|proace|talento|primastar|interstar|nv300|nv400|daily|e-?transit|e-?sprinter|e-?vito|id\.? ?buzz)\b/i;

export type VanHints = {
  vehicleType?: string | null;
  cocCategory?: string | null;
  makeModel?: string | null;
  /** Papildu teksti (izsoles virsbūves tips, kategorija u.c.). */
  extra?: readonly (string | null | undefined)[];
};

/** Vai transportlīdzeklis ir furgons (kravas N1/N2 kategorija, virsbūves tips vai zināms furgona modelis). */
export function isVanVehicle(h: VanHints): boolean {
  const type = String(h.vehicleType ?? "");
  const cat = String(h.cocCategory ?? "").trim().toUpperCase();
  if (/^N[12]\b/.test(cat) || /\(N[12]\)|\bN[12]G?\b/.test(type)) return true;
  if (/krav/i.test(type) && !/(vilcējs|piekab)/i.test(type)) return true;
  const texts = [type, String(h.makeModel ?? ""), ...(h.extra ?? []).map((x) => String(x ?? ""))];
  if (texts.some((t) => VAN_WORD_RE.test(t))) return true;
  return VAN_MODEL_RE.test(String(h.makeModel ?? ""));
}

/** Furgons bez baltā fona taisnstūra (Nils 18.12, 5A) - tas pats zīmējums, tikai caurspīdīgs. */
export const DAMAGE_VAN_TOP_TRANSPARENT_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  DAMAGE_VAN_TOP_SVG.replace('<rect width="180" height="270" fill="#fff"/>', ""),
)}`;

/** Silueta bilde: furgonam - furgons, citiem - esošais sedans. */
export function vehicleTopDataUri(isVan: boolean): string {
  return isVan ? DAMAGE_VAN_TOP_DATA_URI : damageCarTopDataUri();
}

/** Bojājumu siluets bez baltā fona: furgonam - furgons, citiem - sedans ar caurspīdīgu fonu. */
export function vehicleTopTransparentDataUri(isVan: boolean): string {
  return isVan ? DAMAGE_VAN_TOP_TRANSPARENT_DATA_URI : damageCarTopTransparentDataUri();
}

/** Pašreizējās (sinhronās) PDF renderēšanas siluets - lai dziļās shēmas (lakas karte u.c.) to ņem bez parametru ķēdes. */
let currentIsVan = false;

export function withVehicleSilhouette<T>(isVan: boolean, fn: () => T): T {
  const prev = currentIsVan;
  currentIsVan = isVan;
  try {
    return fn();
  } finally {
    currentIsVan = prev;
  }
}

/** Siluets pašreizējai renderēšanai (noklusēti - sedans). */
export function currentVehicleTopDataUri(): string {
  return vehicleTopDataUri(currentIsVan);
}

/** Furgons pēc izsoles ierakstu laukiem (marka/modelis, virsbūve, kategorija). */
export function auctionRecordsLookLikeVan(records: readonly Pick<ThecarapiAdminRecord, "fields">[]): boolean {
  const fields = records.flatMap((r) => r.fields);
  const makeModel = fields.filter((f) => /^(make|model|model_name|title)$/i.test(f.key)).map((f) => f.value).join(" ");
  const extra = fields.filter((f) => /body|karosser|categor|vehicle_?type|type_of_vehicle/i.test(f.key)).map((f) => f.value);
  return isVanVehicle({ makeModel, extra });
}

/** Siluets pašreizējai renderēšanai bez baltā fona (bojājumu zonu kartītes). */
export function currentVehicleTopTransparentDataUri(): string {
  return vehicleTopTransparentDataUri(currentIsVan);
}
