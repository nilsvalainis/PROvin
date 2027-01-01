/**
 * OFICIĀLĀ DĪLERA DATI: „Lielie darbi” / lielie mezgli.
 *
 * Apkope pie mezgla (eļļa, filtrs, ATF, šķidrumi, sveces, pārbaude, skalošana)
 * NAV agregāta maiņa. Tikai reāla nomaiņa, kapitālais remonts, REMAN/Austausch
 * vai lielā mezgla rinda detaļu sarakstā (CAPS + part number).
 * Izņēmums sarakstā (ne vizītes veidā): ātrumkārbas / sadales kārbas / diferenciāļa eļļas
 * maiņa ir atsevišķs „Lielie darbi” punkts (Nila lēmums 22.11.2026).
 * Vējstikla / loga stikla nomaiņa paliek Lielie darbi; mazgājamais, apdare,
 * čipa pārbaude/remonts un slotiņas neskaitās.
 * Avoti bieži EN/DE/RU/LV, ar saplēstiem umlautiem un TJ/Symptom/Diagnose/Aktion
 * veidni (Volvo RAW). Izeja jebkurā atskaites valodā.
 */
import {
  DEALER_FIX_ACTION,
  DEALER_REPLACE_ACTION,
  dealerWorkSentences,
  foldDealerWorkText,
  hasDealerPartNumber,
  hasDealerRepairAction,
  isBodyPaintPiece,
  isDealerWorkNotDone,
  isGlassChipOnly,
  mentionsBodyOrPaint,
  mentionsOnlyGlass,
  sentenceNamesBodyRepair,
  sentenceNamesGeneralBodyRepair,
  sentenceNamesRepairOf,
  stripUnitAncillaries,
} from "@/lib/dealer-work-parts";
import { isEngineOilChangeWork } from "@/lib/oil-change-intervals";

export { foldDealerWorkText, normalizeBrokenDealerUmlauts } from "@/lib/dealer-work-parts";

export type DealerMajorAssemblyId =
  | "accident_repair"
  | "engine"
  | "timing_chain"
  | "timing_belt"
  | "crankshaft_seal"
  | "gearbox"
  | "gearbox_oil"
  | "clutch"
  | "transfer_case"
  | "transfer_case_oil"
  | "differential"
  | "differential_oil"
  | "propshaft"
  | "dual_mass_flywheel"
  | "turbo"
  | "egr"
  | "dpf"
  | "adblue"
  | "water_pump"
  | "air_suspension"
  | "ac_compressor"
  | "body_glass";

/**
 * Mezgla eļļas maiņa (Nila lēmums 22.11.2026): rāda „Lielie darbi” sarakstā kā citus mezglus
 * (pēdējā reize + skaits), bet tā joprojām ir APKOPE - vizītes veids, rutīnas apkope un
 * dzinēja eļļas intervāli nemainās (`hasAnyMajorAssemblyRepair` šos neskaita).
 */
type DealerMajorServiceId = "gearbox_oil" | "transfer_case_oil" | "differential_oil";
const DEALER_MAJOR_SERVICE_IDS: ReadonlySet<string> = new Set<DealerMajorServiceId>([
  "gearbox_oil",
  "transfer_case_oil",
  "differential_oil",
]);
export function isDealerMajorServiceId(id: string): id is DealerMajorServiceId {
  return DEALER_MAJOR_SERVICE_IDS.has(id);
}
type AssemblyPatternId = Exclude<DealerMajorAssemblyId, DealerMajorServiceId>;

export type DealerMajorWorkCategory = "mechanical" | "accident";

export type DealerMajorAssemblySpec = {
  id: DealerMajorAssemblyId;
  label: string;
};

export type DealerMajorWorkHit = {
  id: string;
  label: string;
  factId: string;
  date: string;
  km: string;
  /** Cik reižu mezgls fiksēts dīlera datos (tikai, ja vairāk par vienu); datums / km ir pēdējā reize. */
  count?: number;
  /** Agrāko reižu D-ID (operatora labojumu savietojamībai). */
  earlierFactIds?: string[];
};

/** Kārtība PDF kopsavilkumā. Etiķetes ir LV atslēgas `client-report-i18n`. */
export const MAJOR_ASSEMBLY_SPECS: readonly DealerMajorAssemblySpec[] = [
  { id: "accident_repair", label: "Negadījuma / virsbūves remonts" },
  { id: "engine", label: "Dzinējs" },
  { id: "timing_chain", label: "Sadales ķēde" },
  { id: "timing_belt", label: "Zobsiksna" },
  { id: "crankshaft_seal", label: "Kloķvārpstas blīvslēgs" },
  { id: "gearbox", label: "Ātrumkārba" },
  { id: "gearbox_oil", label: "Ātrumkārbas eļļas maiņa" },
  { id: "clutch", label: "Sajūgs" },
  { id: "transfer_case", label: "Sadales kārba" },
  { id: "transfer_case_oil", label: "Sadales kārbas eļļas maiņa" },
  { id: "differential", label: "Diferenciālis / reduktors" },
  { id: "differential_oil", label: "Diferenciāļa eļļas maiņa" },
  { id: "propshaft", label: "Kardāns" },
  { id: "dual_mass_flywheel", label: "Divmasu spararats" },
  { id: "turbo", label: "Turbokompresors" },
  { id: "egr", label: "EGR dzesētājs / vārsts" },
  { id: "dpf", label: "Kvēpu filtrs (DPF)" },
  { id: "adblue", label: "AdBlue / SCR sistēma" },
  { id: "water_pump", label: "Ūdens sūknis" },
  { id: "air_suspension", label: "Piekares pneimobalons" },
  { id: "ac_compressor", label: "Kondicioniera kompresors" },
  { id: "body_glass", label: "Virsbūve / stikls" },
];

/**
 * Negadījums / apdrošināšanas gadījums: pats vārds nozīmē bojājuma novēršanu.
 * Folded NFKD (bez diakritikas, mazie burti, ß -> ss).
 */
const ACCIDENT_EVENT_RE =
  /unfall(?!verhut)\p{L}*|accident\p{L}*|collision\p{L}*|\bcrash\p{L}*|kollision\p{L}*|(?:pec|после)\s+(?:avarij|авари)\p{L}*|avarij\p{L}*\s+(?:remont|bojajum|sek|gadijum)|negadijum\p{L}*|sadursm\p{L}*|дтп|авари(?:я|и|ю|ей)(?!\p{L})|столкновен\p{L}*|versicherungs(?:schaden|fall|reparatur)|haftpflichtschaden|kaskoschaden|insurance\s+(?:repair|claim|job|damage|case)|apdrosinasan\p{L}*\s+(?:remont|gadijum|atlidzib|lieta)|страхов\p{L}*\s+(?:случа|ремонт)|havarie|schadensfall|(?<!\p{L})(?:schadeherstel|aanrijding|ongeval)\p{L}*|krock(?!kudd)\p{L}*|(?:kollisions|krock|bil)?skad(?:e|a|or)?reparation\p{L}*|skadeudbedring|p[aå]kørsel\p{L}*|p[aå]korsel\p{L}*|wypad(?:ek|k)\p{L}*|powypadkow\p{L}*|kolizj\p{L}*|st[lł]uczk\p{L}*|(?<!\p{L})sinistre|apres\s+choc/u;

/** Apdrošināšanas gadījums: bez avārijas vārda un tikai ar stiklu tas ir stikla darbs, ne negadījums. */
const INSURANCE_EVENT_RE =
  /versicherungs(?:schaden|fall|reparatur)|kaskoschaden|insurance\s+(?:repair|claim|job|damage|case)|apdrosinasan\p{L}*\s+(?:remont|gadijum|atlidzib|lieta)|страхов\p{L}*\s+(?:случа|ремонт)|(?<!\p{L})sinistre/gu;

/** Bojājuma novēršana: negadījuma / virsbūves remonts tikai tad, ja teikumā nosaukta virsbūves detaļa vai krāsošana. */
const DAMAGE_REPAIR_RE =
  /(?:after|due\s+to|following)\s+(?:damage|impact)|damage\s+repair|repair\s+of\s+(?:the\s+)?damage|pec\s+bojajum|bojajum\p{L}*\s+(?:novers|remont)|lackschaden|nach\s+schaden|schadensbehebung|schaden\s+(?:behoben|instandgesetzt|repariert)|после\s+(?:повреждени|удар)|устранени\p{L}*\s+повреждени/u;

/** Drošības sistēmas / sensori / vadības bloki ar „collision/Unfall/Karosserie” vārdu - nav bojājums. */
const ACCIDENT_SYSTEM_NOT_DAMAGE_RE =
  /(?:collision|crash|unfall|accident|kollision)\p{L}*[\s-]*(?:warn|avoid|mitigat|sensor|detect|kudd|daten|alert|assist|preven|data|meld|schutz|camera|radar|kalibr|calibr)|pre[\s-]?(?:collision|crash)|notbrems|notruf|e[\s-]?call|karosser\p{L}*[\s-]*(?:steuer|elektr|modul|computer|control)|body\s+(?:control|module|computer|electronic)|bcm\b/u;

/**
 * 17.12 (5. kārta, Opel Vivaro 2014): priekšdaļas nesošā struktūra (šķērssija / Querträger / Schlossträger /
 * frontes modulis / lonžerons) VAI dzesēšanas pakete kopā (radiators + interkūlers / kondensators) ar
 * priekšdaļas vārdu - bojājuma (priekšdaļas) remonts, arī bez «Unfall» vārda.
 */
const FRONT_STRUCTURE_RE =
  /querträger|quertrager|schlosstrager|schlossträger|frontmaske|frontend[\s-]?(?:trager|modul\p{L}*|carrier)|front[\s-]?end\s+(?:carrier|module|panel)|(?:front\s+)?cross[\s-]?member|radiator\s+(?:support|core\s+support)|skerssij\p{L}*|sķērssij\p{L}*|lonzeron\p{L}*|lonžeron\p{L}*|langstrager|längsträger|chassis\s+leg/u;
const COOLING_PARTS_RE: readonly RegExp[] = [
  /(?<!ladeluft)(?<!ladeluft-)k(?:u|ü)hler(?!flussig|mittel|schlauch|wasser)|(?<!\p{L})radiator\p{L}*/u,
  /ladeluftk(?:u|ü)hler|intercooler|interk(?:u|ū)ler\p{L}*|charge\s+air\s+cooler/u,
  /kondensator\p{L}*|condenser|klimakondensator/u,
];

/** Kārbas vai aizmugures šķērssija nav priekšdaļas bojājums; skrūve vai bukse nav pati šķērssija. */
const NOT_FRONT_STRUCTURE_RE =
  /getriebe|gearbox|transmission|karb\p{L}*|hinter\p{L}*|(?<!\p{L})(?:rear|heck)(?!\p{L})|aizmugur\p{L}*|задн\p{L}*/u;
const STRUCTURE_SMALL_PART_RE =
  /schraube|buchse|dichtung|(?<!\p{L})(?:bush|bolt|screw|bracket|seal|cover)\p{L}*|buks\p{L}*|skruv\p{L}*|blive\p{L}*|vacin\p{L}*/u;

export function isFrontStructureRepairClause(folded: string): boolean {
  if (isDealerWorkNotDone(folded) || !(hasDealerRepairAction(folded) || hasDealerPartNumber(folded))) return false;
  if (FRONT_STRUCTURE_RE.test(folded) && !NOT_FRONT_STRUCTURE_RE.test(folded) && !STRUCTURE_SMALL_PART_RE.test(folded)) {
    return true;
  }
  const parts = COOLING_PARTS_RE.filter((re) => re.test(folded)).length;
  return parts >= 2 && /(?<!\p{L})(?:vorne?|front|prieksa|priekse\p{L}*|bumper|bamper\p{L}*|stossfanger|scheinwerfer|headl\p{L}*|lukturi?\p{L}*)(?!\p{L})/u.test(folded);
}

/** „Bez negadījumiem” / „unfallfrei” - nav remonts. */
const ACCIDENT_NEGATION_RE =
  /unfallfrei|schadefri|schadevrij|sans\s+accident|ingen\s+(?:skad|olyck|kollision)|bezwypadkow|kein\p{L}*\s+unfall|ohne\s+unfall|accident[\s-]?free|no\s+(?:accident|collision|damage)|not\s+involved\s+in|bez\s+(?:avarij|negadijum|bojajum)|nav\s+(?:bijis\s+)?(?:avarij|negadijum)|без\s+(?:дтп|авари|повреждени)|не\s+(?:было|участвовал)/u;

/** Tikai pārbaude / nolasījums (piem. BMW „Accident check”). */
const BODY_CHECK_RE =
  /\bcheck\p{L}*|prufung|gepruft|kontrolle|durchsicht|inspection|inspektion|parbaud\p{L}*|проверк\p{L}*|осмотр|diagnos\p{L}*|диагност\p{L}*|vermessung|gutachten|appraisal|estimate|kostenvoranschlag|tames\p{L}*|смет|apskat\p{L}*|aufnahme/u;

const ASSEMBLY_RE: Record<Exclude<AssemblyPatternId, "accident_repair" | "engine" | "body_glass">, RegExp> = {
  timing_chain:
    /timing\s+chain|steuerkette|[lł]ancuch\p{L}*\s+rozrzadu|sadales\s+mehanisma\s+ked|sadales\s+ked|kedes\s+(komplekt|spriegot|main)|distributieketting|kamkedja|kamk(?:ae|æ)de|tandk(?:ae|æ)de|chaine\s+de\s+distribution|catena\s+di\s+distribuzione|cadena\s+de\s+distribucion|цеп\p{L}*\s+(?:грм|газораспред)/u,
  timing_belt:
    /zobsiksn|pas(?:ek|ka)\s+rozrzadu|ремн\p{L}*\s+грм|sadales\s+siksn|timing\s+belt|zahnriemen|distributieriem|kamrem|tandrem|courroie\s+de\s+distribution|cinghia\s+di\s+distribuzione|correa\s+de\s+distribucion|ремень\s+грм/u,
  crankshaft_seal:
    /kurbelwell(?:en)?(?:simmerring|dicht)|crankshaft\s+seal|klokvarpstas\s+bliv|сальник\s+колен|joint\s+(?:spi|de\s+)?vilebrequin|paraolio\s+albero/u,
  gearbox:
    /atrumkar|parnesumkarb|transmisi|\bkarbas?\b|gearbox|gearkasse|skrzyni\p{L}*\s+bieg|\btransmission\b|getriebe(?!ol)|versnellingsbak|vaxellad|boite(?:\s+de)?\s+vitesses|\bcambio\b|caja(?:\s+de)?\s+cambios|короб\p{L}*(?:\s+передач)?|акпп|мкпп|\bdsg\b|\bdct\b|\bcvt\b|tiptronic|doppelkupplung|divsajug|mechatron|gidroblok|гидроблок|valve\s+body|torque\s+converter|hidrotransform|гидротрансформатор|getriebewechsel|getriebeersatz|getriebetausch/u,
  clutch: /\bclutch(?:\s+kit)?\b|\bsajug|kupplungssatz|\bkupplung\b|\bkobling|\bkoppeling|\bkoppling|kopplings(?:sats|byte)|\bembrayage\b|\bfrizione\b|\bembrague\b|sprzeg[lł]\p{L}*|сцеплени\p{L}*/u,
  transfer_case:
    /(?<!\p{L})transfer[\s-]*(?:case|box|gear\p{L}*|unit)|verteilergetriebe|razdat|раздаточн|sadales\s+karb|boite\s+de\s+transfert|caja\s+de\s+transferencia|tussenbak|fordelningslad/u,
  // Tilta vārds vien („Hinterachsbuchse”, „aizmugurējā tilta bukse”) NAV diferenciālis.
  differential:
    /differential|differenzial|diferencial|дифференциал|achsgetriebe(?!ol)|differentiel|differenziale|differentieel/u,
  propshaft:
    /kardan|prop[\s-]?shaft|kardanwelle|\bcardan\b|gelenkwelle|transmisij\p{L}*\s+uz\s+(?:aizmugurej|prieksej)\p{L}*\s+asi/u,
  dual_mass_flywheel:
    /divmasu|spararat|dual[\s-]?mass|twin\s+mass|flywheel|zweimassen|schwungrad|маховик|vliegwiel|svanghjul|svinghjul|volant\s+bimasse|volano\s+bimassa|ko[lł]\p{L}*\s+dwumas\p{L}*/u,
  turbo: /\bturbo(?:charger|laders?|compresseur|aggregat)?\b|turbobyte|турбокомпрессор|турбин\p{L}*|turbokompresor|turbocompres\p{L}*|turbosprezark\p{L}*|(?<!\p{L})turbin(?:a|as|u)(?!\p{L})/u,
  egr: /\begr\b|\begr[-\s]?(?:ventil|klep|kuhler|koeler|koler)|\bagr\b|\bagr[-\s]?(?:ventil|kuhler|modul|rohr)|abgasruckfuhr\p{L}*|abgaskuhler|exhaust[-\s]?gas\s+recirc\p{L}*|exhaust[-\s]?gas\s+(?:radiator|cooler)|\bexhaust\s+cooler\b|izpludes\s+gazu\s+(?:recirk\p{L}*|dzesetaj\p{L}*)|uitlaatgasrecirculatie|udstodnings?gas\s*recirk\p{L}*/u,
  dpf: /\bdpf\b|\bfap\b|(?:russ)?partikelfilter|russfilter|particulate\s+filter|diesel\s+particulate|sodreju\s+filtr\p{L}*|kvepu\s+filtr\p{L}*|(?:cieto\s+)?dalinu\s+filtr\p{L}*|roetfilter|partikkelfilter|filtre\s+a\s+particules|filtr\p{L}*\s+czastek|сажев\p{L}*\s+фильтр\p{L}*/u,
  adblue:
    /nox[-\s]?(?:sensor|sonde|devej\p{L}*)|(?:adblue|ad\s*blue|\bscr\b|harnstoff\p{L}*|\burea\b|reduktionsmittel\p{L}*)/u,
  water_pump:
    /wasserpumpe|kuhlmittelpumpe|water\s*pump|coolant\s+pump|udens\s*sukn\p{L}*|dzesesanas\s+(?:skidruma\s+)?sukn\p{L}*|waterpomp|ko?e?lvloeistofpomp|pompe\s+a\s+eau|pompa\s+(?:acqua|wody)|bomba\s+de\s+agua|(?:водян\p{L}*\s+)(?:насос|помп)\p{L}*|(?<!\p{L})помп(?:а|ы|у)(?!\p{L})|vandpumpe|k(?:o|ø)lev(?:ae|æ)skepumpe|vattenpump/u,
  air_suspension:
    /pneumatic\s+spring|air\s+spring|air\s+suspension\s+(?:strut|spring|bellows?|bag)|luftfeder\p{L}*|luftbalg|luchtveer|luchtbalg|luftfjed\p{L}*|luftb(?:ae|æ|a)lg|pneimobalon\p{L}*|pneimatisk\p{L}*\s+(?:atsper\p{L}*|balon\p{L}*|amortizator\p{L}*|spilven\p{L}*)|gaisa\s+(?:balon|spilven)\p{L}*|пневмо(?:баллон|подушк|стоик)\p{L}*/u,
  ac_compressor:
    /klima\p{L}*kompressor|kompressor\s+klima\p{L}*|klimaverdichter|kaltemittelverdichter|\bac[-\s]?compressor|air[-\s]?con(?:ditioning|ditioner)?\s+compressor|refrigera\p{L}*\s+compressor|kondicionier\p{L}*\s+kompresor\p{L}*|kompresor\p{L}*\s+kondicionier\p{L}*|aircocompressor|airco[-\s]compressor|aircondition\p{L}*[-\s]?kompressor|\bac[-\s]?kompressor|compresseur\s+(?:de\s+)?clim\p{L}*|компрессор\p{L}*\s+(?:кондиционер|климат)\p{L}*/u,
};

/** Ātrumkārbas eļļa (ATF, Getriebeöl, DSG/S tronic/ZF). Diferenciāļa / sadales kārbas eļļu pirms tam izņem. */
const GEARBOX_OIL_RE =
  /getriebeol\p{L}*|\batf\b|(?:automati\p{L}*\s+)?(?:getriebe|karbas?|atrumkarb\p{L}*|parnesumkarb\p{L}*|transmisij\p{L}*|transmission|gearbox|versnellingsbak|gearkasse|коробк\p{L}*(?:\s+передач)?|акпп|\bdsg|\bdct|\bcvt|s[\s-]?tronic)\p{L}*[\s:.-]*(?:\p{L}+\s+){0,2}(?:ol\b|oil|ell\p{L}*|olie|olja|масл\p{L}*|fluid|skidrum\p{L}*)|(?:ol|oil|ell\p{L}*|olie|масл\p{L}*)[\s-]*(?:wechsel|change|main\p{L}*|замена)\s+(?:\p{L}+\s+){0,2}(?:getriebe|transmission|gearbox|karb\p{L}*|atrumkarb\p{L}*|коробк\p{L}*)/u;

const OIL_WORD = String.raw`(?:ol\p{L}*|oil|ell\p{L}*|olie|olja|масл\p{L}*|fluid|skidrum\p{L}*)`;

/** Diferenciāļa / tilta reduktora eļļa (Achsgetriebeöl, Hinterachsöl, rear axle oil, diferenciāļa eļļa). */
const DIFF_OIL_RE = new RegExp(
  String.raw`(?<!\p{L})(?:hypoid\p{L}*|hipoid\p{L}*|(?:hinter|vorder)?achs(?:getriebe)?|hinterachs\p{L}*|vorderachs\p{L}*|differential\p{L}*|differenzial\p{L}*|diferencia\p{L}*|diferenci\p{L}*|дифференциал\p{L}*|(?:rear|front)\s+axle|axle|(?:aizmugurej|prieksej)\p{L}*\s+tilt\p{L}*|tilt\p{L}*\s+reduktor\p{L}*|reduktor\p{L}*|редуктор\p{L}*|мост\p{L}*)[\s:.-]*(?:\p{L}+\s+){0,2}${OIL_WORD}` +
    String.raw`|(?<!\p{L})(?:ol|oil|ell\p{L}*|масл\p{L}*)[\s-]*(?:wechsel|change|main\p{L}*|замена)?\s+(?:\p{L}+\s+){0,2}(?:differential|differenzial|diferenci|дифференциал|редуктор|reduktor|(?:hinter|vorder)?achsgetriebe|hinterachs|rear\s+axle)\p{L}*`,
  "u",
);

/** Sadales kārbas eļļa (Verteilergetriebeöl, transfer case oil, раздаточная коробка). */
const TRANSFER_OIL_RE = new RegExp(
  String.raw`(?<!\p{L})(?:verteilergetriebe|transfer(?:\s+case|\s+box)?|razdat\p{L}*|раздаточн\p{L}*(?:\s+коробк\p{L}*)?|sadales\s+karb\p{L}*|tussenbak|fordelningslad\p{L}*)[\s:.-]*(?:\p{L}+\s+){0,2}${OIL_WORD}` +
    String.raw`|(?<!\p{L})(?:ol|oil|ell\p{L}*|масл\p{L}*)[\s-]*(?:wechsel|change|main\p{L}*|замена)?\s+(?:\p{L}+\s+){0,2}(?:verteilergetriebe|transfer\s+(?:case|box)|раздаточн|sadales\s+karb)\p{L}*`,
  "u",
);

const AXLE_DIFF_CONTEXT_RE =
  /diferencial|differenzial|differential|aizmugurej\p{L}*\s+(?:tilt|ass)|prieksej\p{L}*\s+(?:tilt|ass)|\btilt[au]?\b|achsgetriebe|hinterachs/u;

const REDUKTORS_RE = /reduktor|редуктор/u;

const ADBLUE_RE = /adblue|ad\s*blue|\bscr\b/u;

const DUAL_CLUTCH_RE = /dual[\s-]+clutch|doppelkupplung|divsajug/u;

const PROPSHAFT_NOT_GEARBOX_RE =
  /transmisij\p{L}*\s+uz\s+(?:aizmugurej|prieksej)\p{L}*\s+asi|kardan|prop[\s-]?shaft|kardanwelle|gelenkwelle/u;

const GLASS_UNIT_REPLACE_RE =
  /(?:windscreen|windshield|vejstikl|windschutzscheibe|seitenscheibe|heckscheibe|frontscheibe|window\s+glass|side\s+window|door\s+(?:window|glass)|loga\s+stikl|(?:лобов|боков)\p{L}*\s+стекл|stikla)\p{L}*.{0,24}(?:replac|erneuer|ersetzt|getauscht|nomain|maina|wechsel|remplac|sostituit|sustitu|reemplaz|замена)|(?:replac|erneuer|замена|nomain|remplac|sostituit|sustitu|reemplaz)\p{L}*.{0,24}(?:windscreen|windshield|vejstikl|windschutzscheibe|seitenscheibe|window\s+glass|side\s+window|loga\s+stikl|стекл)/u;

const TURBO_OIL_PRODUCT_RE =
  /twinpower|\bturbo\b(?:\s+\w+){0,4}\s+\d{1,2}w\d{2,3}|\d{1,2}w\d{2,3}(?:\s+\w+){0,4}\s+\bturbo\b|\bturbo\b(?:\s+\w+){0,6}\s+\bll[- ]?\d|\bll[- ]?\d(?:\s+\w+){0,6}\s+\bturbo\b/u;

const REMAN_EXCHANGE_RE =
  /\breman(?:ufactured)?\b|\baustauschteil\b|\brp\s+reman\b|\baustausch(?:getriebe|motor|turbo)?\b/u;

const REPAIR_KIT_RE = /repair\s+kit/u;

/** Eļļa / filtrs / šķidrums / sveces / pārbaude / skalošana / papildināšana. */
const CONSUMABLE_RE =
  /(?:motor|engine|getriebe|transmission|gearbox|karbas?|atrumkarb|parnesum|transfer(?:\s+case)?|differential|achs|razdat|раздаточн|reduktor|редуктор|boite|cambio)?(?:\s|-)?(?:oil|ol\b|\bell(?:as?|u|am|ai)\b|huile|olio|aceite|olja\b|olie\b|масло|масла|маслу)|oil(?:\s+and\s+filter)?(?:\s+(?:change|service|replacement|filter))?|\bfilter\b|filtr\p{L}*|olwechsel|oilwechsel|filterwechsel|\bvidange\b|atf\b|dexron|mercon|fluid|skidrum|жидкост|coolant|kuhlmittel|antifreeze|dzesesan|антифриз|охлажд|brake\s+fluid|bremsfluss|bremzu\s+skidrum|тормозн\p{L}*\s+жидкост|spark\s*plugs?|zundkerz|aizdedzes\s+svec|свеч|inspection|inspektion|apskate|осмотр|fahrzeugcheck|wartung|\bcheck\b|prufung|parbaud|проверк|top[- ]?up|nachfull|papildin|долив|flush|spulung|skalos|промыв|диагност|diagnos|lube(?:\s+service)?|long[\s-]?life|pollen|cabin\s+filter|luftfilter|innenraumfilter|microfilter|gaisa\s+filtr|degvielas\s+filtr|fuel\s+filter|salona\s+gaisa/u;

const CONSUMABLE_COMPOUND_RE =
  /getriebeol\p{L}*|motorol\p{L}*|achs(?:getriebe)?ol\p{L}*|haldexol\p{L}*|hinterachs\p{L}*\s+ol\p{L}*|ol[- ]und[- ]filter|масла?\s+и\s+фильтра?/u;

const OVERHAUL_RE =
  /overhaul|rebuild|rebuilt|instandgesetz|instandsetz|uberholt|generaluberhol|kapitalais\s+remont|капитальн\p{L}*\s+ремонт|переборк|recondition/u;

const UNIT_REPAIR_VERB_RE =
  /replac\p{L}*|\brep\.|exchang\p{L}*|swapp\p{L}*|getauscht|erneuert|ausgetauscht|austausch|ersetzen|nomain|wechsel|zamena|замена|заменен\p{L}*|\bchange\b|maina|\bremont|ремонт|repaired|reparatur|repariert|erneuerung|tausch(?:en|te)?|ersetzt|vervangen|bytt|udskift\p{L}*|parkras|lackier|remplac\p{L}*|sostituit\p{L}*|sostituz\p{L}*|reemplaz\p{L}*|sustitu\p{L}*|cambiato/u;

const CAMPAIGN_CLAUSE_RE =
  /\bqb\b|acc(?:ording)?\.?\s*to:?\s*qb|nach\s+qb|technische\s+aktion|safety\s+recall|\brecalls?\b|ruckruf|service\s+action|field\s+fix|\btsb\b|\bsib\b/u;

const SOFTWARE_RE =
  /software\s+control\s+module|control\s+module\s+download|software\s+update|total\s+upgrade|vcm\s*\/?\s*cmq\s+upgrade|steuergerat|programmierung|codierung|downloading/u;

const COURTESY_CAR_RE = /ersatzwagen|courtesy\s+car|replacement\s+vehicle|mainas\s+auto/u;

const COMFORT_INTERIOR_RE =
  /sun\s*roof|schiebedach|panoramadach|dachkaset|wind\s+deflector|upholstery|sitzkissen|sitzbezug|sitzkissenbezug|interior\s+trim/u;

const CHECK_NO_FAULT_RE = /ohne\s+befund|no\s+fault|bez\s+defekta|nav\s+konstatet/u;

/** Sajūga cilindrs / pedālis / šķidrums nav sajūga (komplekta) maiņa. */
const CLUTCH_ANCILLARY_RE =
  /geberzylinder|nehmerzylinder|kupplungs(?:geber|nehmer|pedal|schalter|leitung|flussigkeit)|clutch\s+(?:master\s+|slave\s+)?cylinder|clutch\s+(?:fluid|pedal|switch|line|hose)|sajuga\s+(?:galven\p{L}*\s+|darba\s+)?cilindr\p{L}*|sajuga\s+(?:pedal\p{L}*|skidrum\p{L}*|sledz\p{L}*|devej\p{L}*|trose\p{L}*)/u;

/** AdBlue / SCR sistēmas detaļa (šķidruma uzpilde vien nav remonts). */
const ADBLUE_COMPONENT_RE =
  /tank|behalter|tvertn\p{L}*|pumpe?\b|pump\b|sukn\p{L}*|modul\p{L}*|dosier\p{L}*|dosing|doser|metering|injector|injektor|einspritz\p{L}*|sprausl\p{L}*|iesmidzin\p{L}*|sensor\p{L}*|sonde|devej\p{L}*|leitung|\bline\b|heater|heiz\p{L}*|sildit\p{L}*|katalysator|catalyst|catalytic|katalizator\p{L}*|steuergerat|control\s+unit|vadibas\s+blok\p{L}*|system\p{L}*|sistem\p{L}*/u;

const ADBLUE_REFILL_RE = /nachfull\p{L}*|auffull\p{L}*|befull\p{L}*|top[-\s]?up|refill\p{L}*|uzpild\p{L}*|papildin\p{L}*|bijvullen|p(?:a|å)fyld\p{L}*/u;

/** Kondicioniera kompresora šļūtene / siksna / sajūgs / smērviela nav kompresora maiņa. */
const AC_COMPRESSOR_ANCILLARY_RE =
  /schlauch|\bhose\b|leitung|\bline\b|riemen|\bbelt\b|siksn\p{L}*|caurul\p{L}*|slauten\p{L}*|magnetkupplung|\bclutch\b|lubricant|smerviel\p{L}*|kompressorol|compressor\s+oil/u;

const DPF_CLEAN_RE = /reinig\p{L}*|gereinigt|clean\p{L}*|tiris\p{L}*|iztir\p{L}*|skalos\p{L}*|regener\p{L}*|регенерац\p{L}*/u;

/** FAP piedevas (Eolys) bāka / uzpilde - DPF sistēmas apkope, ne paša filtra nomaiņa. */
const DPF_ADDITIVE_RE = /eolys|additiv\p{L}*|piedev\p{L}*|\badditive\b|additivtank/u;

/** Kārbas eļļas līmeņa pārbaude / noplūde nav maiņa. */
const GEARBOX_OIL_NOT_CHANGE_RE =
  /nachfull\p{L}*|nachgefullt|verlust\p{L}*|diagnos\p{L}*|top[-\s]?up|papildin\p{L}*|долив\p{L}*|olstand|\bstand\b|\blevel\b|limen\p{L}*|pruf\p{L}*|\bcheck\p{L}*|parbaud\p{L}*|leck\p{L}*|\bleak\p{L}*|undicht\p{L}*|noplud\p{L}*|suc\p{L}*|kuhler|cooler|dzesetaj\p{L}*|wanne|\bpan\b|vacel\p{L}*|leitung|\bline\b|schlauch|\bhose\b|dicht\p{L}*|\bseal\p{L}*|bliv\p{L}*/u;

function uniqueNonEmpty(parts: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const t = part.replace(/\s+/g, " ").trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

function splitClauses(folded: string): string[] {
  const protectedAbbrev = folded.replace(/\bacc\./g, "acc");
  return uniqueNonEmpty(protectedAbbrev.split(/[\n;/|]+|(?<=\w)[:.]\s+/));
}

function isRemanOrExchange(folded: string): boolean {
  REMAN_EXCHANGE_RE.lastIndex = 0;
  return REMAN_EXCHANGE_RE.test(folded);
}

function isTurboOilProduct(folded: string): boolean {
  TURBO_OIL_PRODUCT_RE.lastIndex = 0;
  if (TURBO_OIL_PRODUCT_RE.test(folded)) return true;
  if (!/\bturbo\b/u.test(folded)) return false;
  if (isEngineOilChangeWork(folded)) return true;
  CONSUMABLE_RE.lastIndex = 0;
  return CONSUMABLE_RE.test(folded) && !/turbo(?:charger|lader|kompresor)/u.test(folded);
}

function isAdBlueReducer(folded: string): boolean {
  ADBLUE_RE.lastIndex = 0;
  REDUKTORS_RE.lastIndex = 0;
  return ADBLUE_RE.test(folded) && REDUKTORS_RE.test(folded);
}

/** Programmatūra, maiņas auto un salona komforts teikuma daļā - ne mezgla vai virsbūves darbs. */
const skipPiece = (raw: string): boolean => isSoftwareClause(raw) || isCourtesyCarClause(raw) || isComfortInteriorClause(raw);

/** Kosmētisks remonts ir virsbūves darbs, bet ne negadījums. */
const COSMETIC_RE = /kosmet|cosmetic|(?:smart|spot)[\s-]*repair/u;

/** Apdrošināšanas gadījums, kurā nosaukts tikai stikls («Versicherungsschaden Frontscheibe»). */
function isInsuranceGlassOnly(folded: string): boolean {
  const rest = folded.replace(INSURANCE_EVENT_RE, " ");
  return rest !== folded && !ACCIDENT_EVENT_RE.test(rest) && mentionsOnlyGlass(folded);
}

/**
 * Negadījuma / virsbūves remonts vienā teikumā: negadījuma vārds, priekšdaļas nesošā struktūra, vispārīgs
 * «virsbūves remonts» vai virsbūves darbs pēc bojājuma. Viena paneļa maiņa vai krāsošana bez šādas norādes
 * ir «Virsbūve / stikls», ne negadījums. Atsaukumi, pārbaudes, mazgāšana, «bez negadījumiem» neskaitās.
 */
function isAccidentRepairClause(folded: string): boolean {
  if (isCampaignClause(folded) || isSoftwareClause(folded) || isCourtesyCarClause(folded)) return false;
  if (ACCIDENT_NEGATION_RE.test(folded) || ACCIDENT_SYSTEM_NOT_DAMAGE_RE.test(folded)) return false;
  if (isFrontStructureRepairClause(folded)) return true;
  if (ACCIDENT_EVENT_RE.test(folded)) {
    if (isInsuranceGlassOnly(folded)) return false;
    return !(BODY_CHECK_RE.test(folded) || isDealerWorkNotDone(folded)) || (hasDealerRepairAction(folded) && !isDealerWorkNotDone(folded));
  }
  if (sentenceNamesGeneralBodyRepair(folded, skipPiece)) return !COSMETIC_RE.test(folded);
  if (!DAMAGE_REPAIR_RE.test(folded) || isDealerWorkNotDone(folded)) return false;
  return hasDealerRepairAction(folded) && mentionsBodyOrPaint(folded) && !mentionsOnlyGlass(folded);
}

/** «Virsbūve / stikls»: paneļa vai stikla nomaiņa, remonts, krāsošana. Akmens skaidas remonts neskaitās. */
function isBodyGlassClause(folded: string): boolean {
  if (isCampaignClause(folded) || isGlassChipOnly(folded)) return false;
  if (isAccidentRepairClause(folded) && !GLASS_UNIT_REPLACE_RE.test(folded)) return false;
  if (isInsuranceGlassOnly(folded)) return !isDealerWorkNotDone(folded) && !BODY_CHECK_RE.test(folded);
  return sentenceNamesBodyRepair(folded, skipPiece);
}

export function isAccidentRepairWork(works: string): boolean {
  const folded = foldDealerWorkText(works);
  if (!folded) return false;
  return dealerWorkSentences(folded).some(isAccidentRepairClause);
}

export function dealerMajorWorkCategory(id: string): DealerMajorWorkCategory {
  return id === "accident_repair" ? "accident" : "mechanical";
}

/** Stūres, sadales, tilta un logu mehānisma «Getriebe» nav ātrumkārba; drošinātāju «kārba» arī nav. */
const NOT_GEARBOX_NAME_RE =
  /(?:lenk|verteiler|achs|winkel|wischer|scheibenwischer|fensterheber|schnecken|stell|vorgelege|nebenantriebs)getriebe\p{L}*|(?:steering|transfer|angle)\s+(?:gearbox|gear|box)|fordelerge\p{L}*|раздаточн\p{L}*(?:\s+короб\p{L}*)?|рулев\p{L}*\s+короб\p{L}*|(?:sadales|razdales|drosinataj\p{L}*|savienojum\p{L}*|vadibas|stures)\s+karb\p{L}*|caja\s+de\s+(?:transferencia|direccion)|\bcambio\b(?=\s+(?:de(?!\s+marchas)|del|dell|di|gomme|pneumatici)(?!\p{L}))/gu;

/** Sakabes āķis, Haldex / viskomufta un kompresora mufta nav transmisijas sajūgs. */
const NOT_CLUTCH_NAME_RE =
  /(?:haldex|visko?|viscous|anhanger|abnehmbar\p{L}*|magnet|lamellen|lufter|fan|ventilator\p{L}*)[\s-]*(?:kupplung|clutch|koppeling|koppling|kobling|sajug)\p{L}*/u;

function mentionsAssembly(folded: string, assembly: DealerMajorAssemblyId): boolean {
  if (isDealerMajorServiceId(assembly)) return false;
  switch (assembly) {
    case "accident_repair":
      return isAccidentRepairClause(folded);
    case "body_glass":
      return isBodyGlassClause(folded);
    case "engine":
      return ENGINE_NAME_RE.test(folded);
    case "turbo":
      return !isTurboOilProduct(folded) && ASSEMBLY_RE.turbo.test(folded);
    case "gearbox":
      return !PROPSHAFT_NOT_GEARBOX_RE.test(folded) && ASSEMBLY_RE.gearbox.test(folded.replace(NOT_GEARBOX_NAME_RE, " "));
    case "clutch":
      if (CLUTCH_ANCILLARY_RE.test(folded) || NOT_CLUTCH_NAME_RE.test(folded)) return false;
      if (AC_COMPRESSOR_ANCILLARY_RE.test(folded) && ASSEMBLY_RE.ac_compressor.test(folded)) return false;
      return ASSEMBLY_RE.clutch.test(folded.replace(DUAL_CLUTCH_RE, " "));
    case "adblue":
      if (!ASSEMBLY_RE.adblue.test(folded)) return false;
      if (/nox[-\s]?(?:sensor|sonde|devej)/u.test(folded)) return true;
      return ADBLUE_COMPONENT_RE.test(folded) && !ADBLUE_REFILL_RE.test(folded);
    case "ac_compressor":
      return ASSEMBLY_RE.ac_compressor.test(folded) && !AC_COMPRESSOR_ANCILLARY_RE.test(folded);
    case "differential":
      if (isAdBlueReducer(folded)) return false;
      if (ASSEMBLY_RE.differential.test(folded)) return true;
      return REDUKTORS_RE.test(folded) && AXLE_DIFF_CONTEXT_RE.test(folded);
    default:
      return ASSEMBLY_RE[assembly].test(folded);
  }
}

/** Krāsošanas / gruntēšanas pazīme virsbūvei (ne salona apdarei, ne krāsas kopšanai) - kādā darbu rindā. */
export function isDealerPaintWork(works: string): boolean {
  for (const line of (works ?? "").split(/\r?\n+/)) {
    const folded = foldDealerWorkText(line);
    if (folded && isBodyPaintPiece(folded)) return true;
  }
  return false;
}

function hasConsumableSignal(folded: string): boolean {
  CONSUMABLE_RE.lastIndex = 0;
  CONSUMABLE_COMPOUND_RE.lastIndex = 0;
  return CONSUMABLE_RE.test(folded) || CONSUMABLE_COMPOUND_RE.test(folded);
}

function isOverhaul(folded: string): boolean {
  OVERHAUL_RE.lastIndex = 0;
  return OVERHAUL_RE.test(folded);
}

function hasUnitRepairVerb(folded: string): boolean {
  const withoutKits = folded.replace(REPAIR_KIT_RE, " ");
  UNIT_REPAIR_VERB_RE.lastIndex = 0;
  return UNIT_REPAIR_VERB_RE.test(withoutKits);
}

function isCampaignClause(folded: string): boolean {
  CAMPAIGN_CLAUSE_RE.lastIndex = 0;
  return CAMPAIGN_CLAUSE_RE.test(folded);
}

function isSoftwareClause(folded: string): boolean {
  SOFTWARE_RE.lastIndex = 0;
  return SOFTWARE_RE.test(folded);
}

function isCourtesyCarClause(folded: string): boolean {
  COURTESY_CAR_RE.lastIndex = 0;
  return COURTESY_CAR_RE.test(folded);
}

function isComfortInteriorClause(folded: string): boolean {
  COMFORT_INTERIOR_RE.lastIndex = 0;
  return COMFORT_INTERIOR_RE.test(folded);
}

/* ---------- Dzinējs: tikai pats agregāts ---------- */

/** Vārds «dzinējs» bieži ir cita darba daļa (dzinēja eļļa, spilvens, pārsegs), tāpēc darbībai jābūt tieši blakus. */
const ENGINE_WORD = String.raw`(?:(?<!\p{L})(?:rp\s+)?(?:reman\p{L}*[\s-]+|austausch-?)?(?:engine|motor(?:en|n|s)?|moteur|motore|silnik\p{L}*|(?:short|long)\s+block)(?!\p{L})|(?<!\p{L})dzinej(?:s|a|u|am|i)(?!\p{L})|(?<!\p{L})двигател(?:ь|я|ю|ем)(?!\p{L}))`;
const ENGINE_QUALIFIER = String.raw`(?:rp|reman\p{L}*|exchange|austausch\p{L}*|complete|komplett\p{L}*|kompl|pilns|new|neu\p{L}*|jaun\p{L}*|unit|assembly|assy|agregat\p{L}*|block|bloc|bloks|short|long|used|gebraucht\p{L}*|lietot\p{L}*|benzin\p{L}*|dizel\p{L}*|diesel\p{L}*|petrol|\d[\p{L}\d.]*|[a-z]\d{2}[a-z\d]*)`;
/** Bez salikteņiem: «Kühlmittelwechsel Motor» maina šķidrumu, ne dzinēju. */
const ENGINE_ACTION = `(?:${`${DEALER_REPLACE_ACTION}|${DEALER_FIX_ACTION}`.replace(/(^|\|)\\p\{L\}\*/gu, "$1(?:aus|ausge|ge|ab)?")}|kapitalais\\s+remonts|generaluberhol\\p{L}*)`;
const ENGINE_AND_MORE = String.raw`(?:\s+(?:and|und|un|et|och|og|en|и|&|\+)\s+\p{L}+)?`;
const NOT_CONSUMABLE_NEXT = String.raw`(?!\p{L})(?!\s+(?:of\s+)?(?:oil|ol|olie|olja|filter\p{L}*|coolant|fluid|ell\p{L}*|filtr\p{L}*|масл\p{L}*))`;
const ENGINE_NAME_RE = new RegExp(ENGINE_WORD, "u");
const ENGINE_ALONE_RE = new RegExp(String.raw`^(?:${ENGINE_QUALIFIER}\s+)*${ENGINE_WORD}(?:\s+${ENGINE_QUALIFIER})*$`, "u");
const ENGINE_UNIT_ACTION_RE = new RegExp(
  String.raw`${ENGINE_WORD}(?:\s+${ENGINE_QUALIFIER})*${ENGINE_AND_MORE}\s+(?:is\s+|was\s+|ir\s+|wurde\s+|a\s+ete\s+)?${ENGINE_ACTION}${NOT_CONSUMABLE_NEXT}` +
    String.raw`|(?<!\p{L})${ENGINE_ACTION}(?!\p{L})\s+(?:(?:the|of|du|de|del|della|el|le|av|af|van|des|vom)\s+){0,2}(?:${ENGINE_QUALIFIER}\s+)*${ENGINE_WORD}(?:\s+${ENGINE_QUALIFIER})*${ENGINE_AND_MORE}(?=\s*(?:$|[.()+&]))` +
    String.raw`|motorwechsel|motorersatz|motortausch|motorbyte|motorreparatur|motorinstandsetzung|motoruberholung|motorschaden\s+(?:behoben|repariert|instandgesetzt)|(?:austausch|tausch|reman-?)motor(?!\p{L})`,
  "u",
);
/** Elektromotors (logu, tīrītāju, sēdekļa, ventilatora) nav auto dzinējs. */
const ELECTRIC_MOTOR_RE =
  /fensterheber|wisch\p{L}*|wiper|window|(?<!\p{L})(?:seat|sitz|sedek\p{L}*|siege)|blower|geblase|lufter|ventilat\p{L}*|(?<!\p{L})fan(?!\p{L})|spiegel|mirror|spogul\p{L}*|heizung|heater|sildit\p{L}*|schiebedach|sunroof|heckklappe|tailgate|(?<!\p{L})(?:door|tur)(?!\p{L})|tiritaj\p{L}*|pacelaj\p{L}*|leve[\s-]vitre|essuie|tergicristal\p{L}*|electric|elektr\p{L}*|electrique|start\p{L}*|(?<!\p{L})(?:abs|epb|egr)(?!\p{L})|bremz\p{L}*|klapp\p{L}*/u;

const ENGINE_SENSOR_RE =
  /^\s*(?:dzineja|engine|motor\p{L}*)\s+(?:\p{L}+\s+){0,3}(?:devej\p{L}*|sensor\p{L}*|sledz\p{L}*|switch|geber|schalter)(?:\s+(?:main\p{L}*|nomain\p{L}*|replac\p{L}*|ersetz\p{L}*))?\s*$/u;

function engineUnitReplaced(sentence: string): boolean {
  if (!ENGINE_NAME_RE.test(sentence) && !/motor/u.test(sentence)) return false;
  if (ELECTRIC_MOTOR_RE.test(sentence) && !/dzinej|двигател|engine/u.test(sentence)) return false;
  if (hasDealerPartNumber(sentence) && ENGINE_ALONE_RE.test(sentence.replace(/\([^)]*\)/gu, " ").replace(/[\s.,]+/gu, " ").trim())) {
    return true;
  }
  const strip = (raw: string) => stripUnitAncillaries(raw.replace(/\([^)]*\)/gu, " "));
  // «Dzinēja eļļas spiediena devēja maiņa» ir devējs, ne dzinēja remonts (Opel, 02.01.2027).
  if (ENGINE_SENSOR_RE.test(sentence)) return false;
  for (const raw of sentence.split(/[,;]+/u)) {
    if (skipPiece(raw) || isDealerWorkNotDone(raw)) continue;
    if (ENGINE_UNIT_ACTION_RE.test(strip(raw))) return true;
  }
  return sentenceNamesRepairOf(sentence, {
    hasPart: (p) => ENGINE_ALONE_RE.test(p),
    strip,
    skip: skipPiece,
    accept: (p) => !hasConsumableSignal(p),
  });
}

/**
 * Intervāla / ekspluatācijas materiālu apkope (ne agregāta maiņa).
 * Tukšs „Apkope” / „Service” bez eļļas, filtra vai šķidruma te NAV.
 */
export function isRoutineMaintenanceWork(works: string): boolean {
  const folded = foldDealerWorkText(works);
  if (!folded) return false;
  if (hasAnyMajorAssemblyRepair(works)) return false;
  return hasConsumableSignal(folded) || isEngineOilChangeWork(works);
}

export function isDealerSoftwareWork(works: string): boolean {
  return isSoftwareClause(foldDealerWorkText(works));
}

export function isCourtesyCarWork(works: string): boolean {
  return isCourtesyCarClause(foldDealerWorkText(works));
}

export function isCheckNoFaultWork(works: string): boolean {
  CHECK_NO_FAULT_RE.lastIndex = 0;
  return CHECK_NO_FAULT_RE.test(foldDealerWorkText(works));
}

export function hasNonCampaignRepairAction(works: string): boolean {
  const folded = foldDealerWorkText(works);
  const withoutCampaignJobs = folded.replace(
    /[^.?\n;]*\b(?:qb|acc(?:ording)?\.?\s*to:?\s*qb|nach\s+qb)[^.?\n;]*/gu,
    " ",
  );
  for (const clause of splitClauses(withoutCampaignJobs)) {
    if (isCampaignClause(clause) || isSoftwareClause(clause) || isCourtesyCarClause(clause)) continue;
    if (hasUnitRepairVerb(clause) || isOverhaul(clause) || isRemanOrExchange(clause)) return true;
    if (hasDealerPartNumber(clause) && hasAnyMajorAssemblyRepair(clause)) return true;
  }
  return false;
}

/** Mezgla nomaiņa / remonts (bez eļļas maiņām, kas ir apkope - sk. `DEALER_MAJOR_SERVICE_IDS`). */
export function hasAnyMajorAssemblyRepair(works: string): boolean {
  return MAJOR_ASSEMBLY_SPECS.some(
    (spec) => !isDealerMajorServiceId(spec.id) && isMajorAssemblyRepairWork(works, spec.id),
  );
}

const DIFF_OIL_STRIP_RE = new RegExp(DIFF_OIL_RE.source, "gu");
const TRANSFER_OIL_STRIP_RE = new RegExp(TRANSFER_OIL_RE.source, "gu");

/** Vispārīgs „transmisija / transmission” (bez „automatic”) var nozīmēt arī tilta eļļu (LV tulkojums „Hypoid axle oil”). */
const GENERIC_TRANSMISSION_RE = /(?<!automat\p{L}*\s+)(?:transmisij\p{L}*|transmission)/gu;

/** Diferenciāļa / sadales kārbas eļļai vajag maiņas vārdu (detaļu rinda „Hypoid axle oil G2 (…)” vien nav maiņa). */
const OIL_CHANGE_SIGNAL_RE =
  /wechsel|gewechselt|erneuer\p{L}*|ersetz\p{L}*|change\p{L}*|replac\p{L}*|renew\p{L}*|flush\p{L}*|spulung|\bservice\b|main\p{L}*|nomain\p{L}*|замен\p{L}*|vervang\p{L}*|verversen|udskift\p{L}*|\bbyte\b|\bbytt\p{L}*|vidange/u;

type OilSentenceHits = {
  transfer: boolean;
  diff: boolean;
  gearboxSpecific: boolean;
  gearboxGeneric: boolean;
  /** Pieminēts tilts / sadales kārba (arī bez maiņas vārda) - vispārīgais „transmisija” attiecas uz to. */
  axleMention: boolean;
};

/**
 * Teikumi bez dalīšanas pie kola: „Automatic transmission: oil and filter change.” ir viens darbs
 * (`splitClauses` to sadalītu „automatic transmission” + „oil and filter change”).
 */
function splitOilSentences(folded: string): string[] {
  return uniqueNonEmpty(folded.replace(/\bacc\./g, "acc").split(/[\n;/|]+|(?<=[\p{L}\d])\.\s+/u));
}

function oilSentenceHits(sentence: string): OilSentenceHits | null {
  if (GEARBOX_OIL_NOT_CHANGE_RE.test(sentence)) return null;
  const change = OIL_CHANGE_SIGNAL_RE.test(sentence);
  const transferMention = TRANSFER_OIL_RE.test(sentence);
  const diffMention = DIFF_OIL_RE.test(sentence);
  const rest = sentence.replace(TRANSFER_OIL_STRIP_RE, " ").replace(DIFF_OIL_STRIP_RE, " ");
  const gearboxAny = GEARBOX_OIL_RE.test(rest);
  const gearboxSpecific = gearboxAny && GEARBOX_OIL_RE.test(rest.replace(GENERIC_TRANSMISSION_RE, " "));
  return {
    transfer: transferMention && change,
    diff: diffMention && change,
    gearboxSpecific,
    gearboxGeneric: gearboxAny && !gearboxSpecific,
    axleMention: transferMention || diffMention,
  };
}

/** Diferenciāļa / sadales kārbas eļļa NAV ātrumkārbas eļļa. Teksts var saturēt RAW + LV tulkojumu. */
function hasOilServiceOf(works: string, id: DealerMajorServiceId): boolean {
  let transfer = false;
  let diff = false;
  let gearboxSpecific = false;
  let gearboxGeneric = false;
  let axleMention = false;
  for (const line of (works ?? "").split(/\r?\n+/)) {
    const folded = foldDealerWorkText(line);
    if (!folded) continue;
    for (const sentence of splitOilSentences(folded)) {
      const h = oilSentenceHits(sentence);
      if (!h) continue;
      transfer ||= h.transfer;
      diff ||= h.diff;
      gearboxSpecific ||= h.gearboxSpecific;
      gearboxGeneric ||= h.gearboxGeneric;
      axleMention ||= h.axleMention;
    }
  }
  if (id === "transfer_case_oil") return transfer;
  if (id === "differential_oil") return diff;
  return gearboxSpecific || (gearboxGeneric && !axleMention);
}

const OIL_SERVICE_UNIT: Record<DealerMajorServiceId, AssemblyPatternId> = {
  gearbox_oil: "gearbox",
  transfer_case_oil: "transfer_case",
  differential_oil: "differential",
};

/**
 * Automātiskās / manuālās ātrumkārbas eļļas maiņa (DE/EN/DA/NL/LV/RU). Diferenciāļa / sadales kārbas
 * eļļa, līmeņa pārbaude, noplūde, dzesētājs u.tml. neskaitās.
 */
export function isGearboxOilChangeWork(works: string): boolean {
  return hasOilServiceOf(works, "gearbox_oil");
}

const PHRASE_BOUNDARY = "|";

function isConsumableToken(token: string): boolean {
  return token !== PHRASE_BOUNDARY && hasConsumableSignal(token);
}

const EXTRA_VERB_TOKEN_RE = /^(?:замен\p{L}*|заменен\p{L}*|nomain\p{L}*)$/u;

function isRepairVerbToken(token: string): boolean {
  if (token === PHRASE_BOUNDARY) return false;
  UNIT_REPAIR_VERB_RE.lastIndex = 0;
  return UNIT_REPAIR_VERB_RE.test(token) || EXTRA_VERB_TOKEN_RE.test(token) || isOverhaul(token);
}

/** Pēcpozīcijas divdabis („getauscht”, „replaced”, „заменена”) - attiecas uz iepriekšējo mezglu. */
const PARTICIPLE_TOKEN_RE = /(?:ed|(?<!men)t|(?<!^зам)ен[аоы]?|ён)$/u;

function phraseTokens(folded: string): string[] {
  return folded
    .replace(/[,;:()]+/gu, ` ${PHRASE_BOUNDARY} `)
    .split(/\s+/u)
    .filter(Boolean);
}

/**
 * Saplūdušā tekstā (piem. „Getriebe getauscht Getriebeöl erneuert”) eļļas vārds nedrīkst
 * bloķēt skaidru mezgla nomaiņas frāzi. Frāze = mezgls + ≤2 vārdi + darbības vārds (vai otrādi),
 * starpā nav eļļas/filtra/šķidruma vārda vai pieturzīmes; darbības vārds-lietvārds
 * („замена”, „replacement”), kam seko eļļa, attiecas uz eļļu, ne mezglu.
 */
function hasExplicitUnitReplacePhrase(
  folded: string,
  assembly: DealerMajorAssemblyId,
  isVerb: (token: string) => boolean = isRepairVerbToken,
): boolean {
  const tokens = phraseTokens(folded);
  const at = (k: number) => (k >= 0 && k < tokens.length ? tokens[k]! : PHRASE_BOUNDARY);
  for (let i = 0; i < tokens.length; i++) {
    for (let len = 1; len <= 2 && i + len <= tokens.length; len++) {
      const parts = tokens.slice(i, i + len);
      if (parts.includes(PHRASE_BOUNDARY)) continue;
      const window = parts.join(" ");
      if (isConsumableToken(window) || !mentionsAssembly(window, assembly)) continue;
      // Uz priekšu: „Getriebe getauscht”, „коробка передач заменена”.
      for (let j = i + len; j < Math.min(tokens.length, i + len + 3); j++) {
        const t = at(j);
        if (t === PHRASE_BOUNDARY || isConsumableToken(t)) break;
        if (isVerb(t)) {
          if (isConsumableToken(at(j + 1)) && !PARTICIPLE_TOKEN_RE.test(t)) break;
          return true;
        }
      }
      // Atpakaļ: „Замена коробки”, „replacement of gearbox”; mezglam nedrīkst sekot eļļas vārds.
      if (isConsumableToken(at(i + len))) continue;
      for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
        const t = at(j);
        if (t === PHRASE_BOUNDARY || isConsumableToken(t)) break;
        if (isVerb(t)) {
          if (isConsumableToken(at(j - 1))) break;
          return true;
        }
      }
    }
  }
  return false;
}

/** Pilna mezgla nosaukumā ir filtra / dzesēšanas vārds - tas nav palīgmateriāls. */
const NAMED_LIKE_CONSUMABLE: ReadonlySet<DealerMajorAssemblyId> = new Set(["dpf", "water_pump"]);
/** Mezgli, kuru nosaukums pats ir palīgdetaļas vārds (blīvslēgs, NOx sensors). */
const KEEPS_ANCILLARY_WORDS: ReadonlySet<DealerMajorAssemblyId> = new Set(["crankshaft_seal", "adblue"]);

function stripForAssembly(assembly: DealerMajorAssemblyId): (raw: string) => string {
  if (KEEPS_ANCILLARY_WORDS.has(assembly)) return (raw) => raw;
  if (assembly === "egr") return (raw) => stripUnitAncillaries(raw.replace(/(?<!\p{L})(egr|agr)[\s-]?modul\p{L}*/gu, "$1 ventil"));
  if (assembly === "air_suspension") return (raw) => stripUnitAncillaries(raw.replace(/(gaisa|pneimatisk\p{L}*)\s+spilven\p{L}*/gu, "pneimobalons").replace(/pneimatisk\p{L}*\s+amortizator\p{L}*/gu, "pneimobalons"));
  if (assembly === "turbo") return (raw) => stripUnitAncillaries(raw.replace(/ladeluft\p{L}*|charge\s+air\s+cooler|intercooler/gu, " "));
  return stripUnitAncillaries;
}

/** Vai teikums fiksē šī mezgla nomaiņu / remontu: mezgls + darbība vienā daļā, REMAN vienība vai detaļas numurs. */
function clauseIsUnitRepairOf(sentence: string, assembly: DealerMajorAssemblyId): boolean {
  if (assembly === "accident_repair") return isAccidentRepairClause(sentence);
  if (assembly === "body_glass") return isBodyGlassClause(sentence);
  if (isCampaignClause(sentence)) return false;
  if (assembly === "engine") return engineUnitReplaced(sentence);
  if (!mentionsAssembly(sentence, assembly)) return false;
  if (assembly === "dpf" && DPF_ADDITIVE_RE.test(sentence)) return false;
  const strip = stripForAssembly(assembly);
  const named = NAMED_LIKE_CONSUMABLE.has(assembly);
  const hasPart = (piece: string) => mentionsAssembly(piece, assembly);

  if (hasDealerPartNumber(sentence)) {
    // «Blīve, turbokompresors (…)» - galvenais vārds ir pirmais.
    const [head = "", ...tail] = sentence.split(/,\s*/u);
    const ancillaryHead = tail.length > 0 && !/\p{L}/u.test(strip(head));
    const consumable = !named && hasConsumableSignal(sentence) && !isRemanOrExchange(sentence);
    if (!ancillaryHead && !consumable && !skipPiece(sentence) && hasPart(strip(sentence))) return true;
  }
  const pieces = sentence.split(/[,;]+/u).filter((p) => !skipPiece(p) && !isDealerWorkNotDone(p));
  if (pieces.some((p) => isRemanOrExchange(p) && hasPart(strip(p)))) return true;
  if (assembly === "dpf" && pieces.some((p) => DPF_CLEAN_RE.test(p) && hasPart(strip(p)))) return true;
  return sentenceNamesRepairOf(sentence, {
    hasPart,
    strip,
    skip: skipPiece,
    accept: (piece) => named || !hasConsumableSignal(piece) || hasExplicitUnitReplacePhrase(piece, assembly),
  });
}

/** Viena atskaite to pašu vizīti klasificē daudzkārt (vizītes veids, kopsavilkums, laika josla, AI konteksts). */
const repairWorkCache = new Map<string, boolean>();
const REPAIR_WORK_CACHE_MAX = 5000;

/** Vai teksts fiksē šī mezgla nomaiņu / kapitālo remontu, ne eļļas-filtra apkopi. */
export function isMajorAssemblyRepairWork(works: string, assembly: DealerMajorAssemblyId): boolean {
  const key = `${assembly}|${works ?? ""}`;
  const cached = repairWorkCache.get(key);
  if (cached !== undefined) return cached;
  const result = computeMajorAssemblyRepairWork(works, assembly);
  if (repairWorkCache.size >= REPAIR_WORK_CACHE_MAX) repairWorkCache.clear();
  repairWorkCache.set(key, result);
  return result;
}

function computeMajorAssemblyRepairWork(works: string, assembly: DealerMajorAssemblyId): boolean {
  if (isDealerMajorServiceId(assembly)) {
    // Eļļas uzpilde pēc paša mezgla nomaiņas ir daļa no nomaiņas, ne atsevišķs darbs.
    return hasOilServiceOf(works, assembly) && !isMajorAssemblyRepairWork(works, OIL_SERVICE_UNIT[assembly]);
  }
  // Katra rinda atsevišķi: `foldDealerWorkText` saplūdina rindas, un citas rindas eļļa / šķidrums
  // (piem. „Anti-freeze” blakus „EGR dzesētājs (11717822350)”) nedrīkst paslēpt mezgla pozīciju.
  for (const line of (works ?? "").split(/\r?\n+/)) {
    const folded = foldDealerWorkText(line);
    if (!folded) continue;
    for (const clause of dealerWorkSentences(folded)) {
      if (clauseIsUnitRepairOf(clause, assembly)) return true;
    }
  }
  return false;
}

/** Mezglu nomaiņas / remonti ierakstā (eļļas maiņas - apkope - šeit neietilpst). */
export function dealerMajorAssembliesInWork(works: string): DealerMajorAssemblyId[] {
  return MAJOR_ASSEMBLY_SPECS.filter(
    (spec) => !isDealerMajorServiceId(spec.id) && isMajorAssemblyRepairWork(works, spec.id),
  ).map(
    (spec) => spec.id,
  );
}

export function majorAssemblyLabel(id: DealerMajorAssemblyId): string {
  return MAJOR_ASSEMBLY_SPECS.find((s) => s.id === id)?.label ?? id;
}

/* ---------- Servisa vizītes galvenes precizācija (PDF) ---------- */

/** Tikai nomaiņa (ne remonts / kapitālais remonts). Teksts jau salocīts (bez diakritikas, mazie burti). */
const REPLACE_VERB_TOKEN_RE =
  /^(?:getauscht|ausgetauscht|austausch\p{L}*|tausch|ersetzt|ersetzen|erneuert|erneuern|gewechselt|replace|replaced|replacement|renewed|exchanged|nomain\p{L}*|aizvietot\p{L}*|замен\p{L}*)$/u;

function isReplaceVerbToken(token: string): boolean {
  return token !== PHRASE_BOUNDARY && REPLACE_VERB_TOKEN_RE.test(token);
}

/** Mezgla nomaiņas precizācija LV (dzimte pēc etiķetes). „Virsbūve / stikls” - bez precizācijas. */
const REPLACED_DETAIL_LV: Partial<Record<DealerMajorAssemblyId, string>> = {
  engine: "nomainīts",
  timing_chain: "nomainīta",
  timing_belt: "nomainīta",
  crankshaft_seal: "nomainīts",
  gearbox: "nomainīta",
  clutch: "nomainīts",
  transfer_case: "nomainīta",
  differential: "nomainīts",
  propshaft: "nomainīts",
  dual_mass_flywheel: "nomainīts",
  turbo: "nomainīts",
  egr: "nomainīts",
  water_pump: "nomainīts",
  air_suspension: "nomainīts",
  ac_compressor: "nomainīts",
};

/**
 * „nomainīts/-a”, ja ierakstā ir skaidra šī mezgla nomaiņa (frāze mezgls + nomaiņas darbības vārds
 * vai REMAN/Austausch vienība). Remonts, kapitālais remonts vai neskaidrs teksts - "".
 */
export function dealerAssemblyReplacedDetail(works: string, assembly: string): string {
  const detail = REPLACED_DETAIL_LV[assembly as DealerMajorAssemblyId];
  if (!detail) return "";
  const id = assembly as DealerMajorAssemblyId;
  const folded = foldDealerWorkText(works);
  if (!folded) return "";
  for (const clause of dealerWorkSentences(folded)) {
    if (!clauseIsUnitRepairOf(clause, id)) continue;
    if (isOverhaul(clause)) continue;
    if (hasExplicitUnitReplacePhrase(clause, id, isReplaceVerbToken)) return detail;
    if (isRemanOrExchange(clause) && mentionsAssembly(clause, id)) return detail;
  }
  return "";
}

/** Teksts salocīts: bez diakritikas (LV „priekšā” -> „prieksa”, RU „й” -> „и”), mazie burti. */
const FRONT_F =
  /(?<!\p{L})(?:vorne?|vorder\p{L}*|front|frontschaden|frontpartie|prieksa|priekse\p{L}*|priekspus\p{L}*|передн\p{L}*|спереди)(?!\p{L})/u;
const REAR_F =
  /(?<!\p{L})(?:hinten|hinter(?:e|en|er|es)?|heck\p{L}*|rear|aizmugur\p{L}*|задн\p{L}*|сзади)(?!\p{L})/u;
const LEFT_F =
  /(?<!\p{L})(?:links|linke[nrs]?|left|lh|kreis\p{L}*|лев(?:ы\p{L}?|ая|ое|ои|ую|ого|ому|ом)|слева)(?!\p{L})/u;
const RIGHT_F =
  /(?<!\p{L})(?:rechts|rechte[nrs]?|right|rh|lab(?:a|ais|aja|ajai|ajam|as|ie|ajos|ajas)|прав(?:ы\p{L}?|ая|ое|ои|ую|ого|ому|ом)|справа)(?!\p{L})/u;

/**
 * Bojājuma zona LV no negadījuma klauzulām („priekšā labajā pusē”, „aizmugurē”).
 * Ja zona nav minēta vai ir pretrunīga (priekšā un aizmugurē, kreisajā un labajā) - "".
 */
export function dealerAccidentZoneDetail(works: string): string {
  const folded = foldDealerWorkText(works);
  if (!folded) return "";
  let front = false;
  let rear = false;
  let left = false;
  let right = false;
  for (const clause of dealerWorkSentences(folded)) {
    if (!isAccidentRepairClause(clause)) continue;
    front ||= FRONT_F.test(clause) || isFrontStructureRepairClause(clause);
    rear ||= REAR_F.test(clause);
    left ||= LEFT_F.test(clause);
    right ||= RIGHT_F.test(clause);
  }
  if ((front && rear) || (left && right)) return "";
  const fb = front ? "priekšā" : rear ? "aizmugurē" : "";
  const side = left ? "kreisajā pusē" : right ? "labajā pusē" : "";
  return [fb, side].filter(Boolean).join(" ");
}
