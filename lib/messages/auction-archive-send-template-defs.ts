import { formatEurFromCents } from "@/lib/money-eur";
import type { MessageTemplateDef, MessageTemplateVar } from "@/lib/messages/types";
import { AUDIT_PRICE_CENTS } from "@/lib/product-prices";

/**
 * «Izsoļu arhīvs» kā atsevišķs pakalpojums - «Sūtīt klientam» logs (Nils 23.11): tie paši 3 gadījumi un
 * bloki kā dīlera datiem («Dati gatavi» / «Datu nav» / «Atcelts»), pielāgoti izsoļu arhīvam. Tikai LV.
 * {{apraksts}} - kas ir arhīvā (izsoles, bildes, nobraukums; cenas tikai ar «Rādīt izsoļu cenas»).
 */

const GROUP = "Izsoļu arhīvs - Sūtīt klientam";

const VIN: MessageTemplateVar = { key: "vin", label: "VIN", sample: "WAUZZZF43PA018831" };
const ZIMOLS: MessageTemplateVar = { key: "zimols", label: "Zīmols (PROVIN.LV / B2B: PROVIN)", sample: "PROVIN.LV", required: true };
const APRAKSTS: MessageTemplateVar = {
  key: "apraksts",
  label: "Arhīva saturs (izsoles, bildes)",
  sample:
    "Arhīvā: 2 izsoles (21.10.2026, Itālija), 84 oriģinālās izsoles bildes ar datumiem, nobraukums un bojājumi pa zonām. Bildēs redzams auto stāvoklis pirms tā ievešanas Latvijā - skrāpējumi, iespējamie bojājumi un citas detaļas, ko pēc remonta vai sakopšanas vairs neredz.",
};
const SUMMA: MessageTemplateVar = { key: "summa", label: "Atgrieztā summa", sample: "24,99 €" };
const KARTE: MessageTemplateVar = { key: "karte", label: "Privāts klients (atmaksa uz karti)", sample: "1" };
const ATLIKUMS: MessageTemplateVar = { key: "atlikums", label: "B2B (atgriezts konta atlikumā)", sample: "" };
const AUDITS_SAITE: MessageTemplateVar = {
  key: "audits_saite",
  label: "AUDITS pasūtīšanas saite",
  sample: "https://www.provin.lv/lv?plan=audits",
  required: true,
};
const OFFER_VARS: MessageTemplateVar[] = [
  { key: "jau_samaksats", label: "Jau samaksāts", sample: "24,99 €" },
  { key: "piemaksa", label: "Piemaksa", sample: "75,00 €" },
  { key: "kopa", label: "Kopā", sample: formatEurFromCents(AUDIT_PRICE_CENTS) },
  { key: "maksajuma_saite", label: "Piedāvājuma saite (tukša = bez piedāvājuma)", sample: "https://www.provin.lv/lv/papildinajums/…" },
];
const REVIEW: MessageTemplateVar = {
  key: "atsauksmes_saite",
  label: "Google atsauksmes saite (tukša = bez lūguma)",
  sample: "https://g.page/r/…/review",
};

const EMAIL_SIGN = ["Ar cieņu,", "{{zimols}}"].join("\n");
const WA_SIGN = "{{zimols}}";

const REFUND_EMAIL = [
  "{{#karte}}",
  "Maksājums{{#summa}} ({{summa}}){{/summa}} ir atmaksāts pilnā apmērā uz karti, ar kuru veicāt apmaksu.",
  "Nauda kontā parasti ir redzama 1-7 dienu laikā (atkarībā no bankas), bieži jau tajā pašā dienā.",
  "{{/karte}}",
  "{{#atlikums}}",
  "Summu {{summa}} atgriezām Jūsu PROVIN konta atlikumā.",
  "{{/atlikums}}",
];

export const AUCTION_ARCHIVE_SEND_TEMPLATE_DEFS: MessageTemplateDef[] = [
  {
    id: "email.auction_archive_send.ready",
    channel: "email",
    group: GROUP,
    title: "E-pasts: izsoļu arhīvs gatavs (piedāvājums / atsauksme)",
    subject: "PROVIN · Atskaite gatava · Izsoļu arhīvs{{#vin}} · {{vin}}{{/vin}}",
    body: [
      "Labdien!",
      "",
      "Jūsu pasūtītais izsoļu arhīvs{{#vin}} auto VIN {{vin}}{{/vin}} ir gatavs - PDF pielikumā.",
      "",
      "{{#apraksts}}",
      "{{apraksts}}",
      "",
      "{{/apraksts}}",
      "{{#maksajuma_saite}}",
      "Izsoļu arhīvs rāda auto stāvokli izsoles dienā. Ja apsverat šī auto pirkšanu, iesakām pilno PROVIN AUDITU. Tajā pašā pasūtījumā papildināsim:",
      "- bojājumu un nobraukuma vēsturi no vairākām Eiropas datubāzēm;",
      "- oficiālā dīlera servisa vēsturi, ja tā pieejama;",
      "- sludinājuma un risku analīzi - konstatētos faktus un ieteikumus, arī klātienes apskatei, lai lēmumu par pirkumu varat pieņemt droši.",
      "",
      "Jau samaksāts: {{jau_samaksats}}",
      "Piemaksa: {{piemaksa}}",
      "Kopā: {{kopa}}",
      "",
      "Apmaksāt: {{maksajuma_saite}} (saite derīga 30 dienas)",
      "",
      "{{/maksajuma_saite}}",
      "Ja ir jautājumi vai pamanāt kļūdu, rakstiet mums - atbildiet uz šo e-pastu.",
      "",
      "{{#atsauksmes_saite}}",
      "Ja mūsu darbs Jums noderēja, būsim pateicīgi par īsu atsauksmi Google: {{atsauksmes_saite}}",
      "",
      "{{/atsauksmes_saite}}",
      EMAIL_SIGN,
    ].join("\n"),
    vars: [VIN, APRAKSTS, ...OFFER_VARS, REVIEW, ZIMOLS],
    htmlKind: "dealer_operator",
  },
  {
    id: "wa.auction_archive_send.ready",
    channel: "whatsapp",
    group: GROUP,
    title: "WhatsApp: izsoļu arhīvs gatavs (piedāvājums / atsauksme)",
    body: [
      "Labdien!",
      "",
      "Jūsu pasūtītais izsoļu arhīvs{{#vin}} auto VIN {{vin}}{{/vin}} ir gatavs - PDF pievienojam zemāk.",
      "",
      "{{#apraksts}}",
      "{{apraksts}}",
      "",
      "{{/apraksts}}",
      "{{#maksajuma_saite}}",
      "Izsoļu arhīvs rāda auto stāvokli izsoles dienā. Ja apsverat pirkumu, tajā pašā pasūtījumā varam sagatavot pilno PROVIN AUDITU: bojājumu un nobraukuma vēsture, dīlera servisa vēsture, sludinājuma analīze un risku izvērtējums ar ieteikumiem klātienes apskatei.",
      "",
      "Piemaksa: {{piemaksa}} (kopā {{kopa}}, jau samaksāts {{jau_samaksats}})",
      "Apmaksāt: {{maksajuma_saite}}",
      "",
      "{{/maksajuma_saite}}",
      "Ja ir jautājumi, rakstiet šeit vai uz info@provin.lv.",
      "",
      "{{#atsauksmes_saite}}",
      "Ja dati noderēja, būsim pateicīgi par īsu atsauksmi Google: {{atsauksmes_saite}}",
      "",
      "{{/atsauksmes_saite}}",
      WA_SIGN,
    ].join("\n"),
    vars: [VIN, APRAKSTS, ...OFFER_VARS, REVIEW, ZIMOLS],
  },
  {
    id: "email.auction_archive_send.no_data",
    channel: "email",
    group: GROUP,
    title: "E-pasts: izsoļu arhīvā datu nav (atmaksa)",
    subject: "PROVIN · Izsoļu arhīvā datu nav, nauda atgriezta{{#vin}} · {{vin}}{{/vin}}",
    body: [
      "Labdien!",
      "",
      "Pārbaudījām auto{{#vin}} VIN {{vin}}{{/vin}} - diemžēl Eiropas izsoļu arhīvā par šo auto ierakstu nav.",
      "",
      ...REFUND_EMAIL,
      "",
      "Ja auto vēl tikai plānojat pirkt, iesakām PROVIN AUDITU: bojājumu un nobraukuma vēsture no vairākām Eiropas datubāzēm, dīlera servisa vēsture, sludinājuma analīze un risku izvērtējums.",
      "",
      "Pasūtīt: {{audits_saite}}",
      "",
      "Ja ir jautājumi vai pamanāt kļūdu, rakstiet mums - atbildiet uz šo e-pastu.",
      "",
      EMAIL_SIGN,
    ].join("\n"),
    vars: [VIN, SUMMA, KARTE, ATLIKUMS, AUDITS_SAITE, ZIMOLS],
    htmlKind: "dealer_operator",
  },
  {
    id: "wa.auction_archive_send.no_data",
    channel: "whatsapp",
    group: GROUP,
    title: "WhatsApp: izsoļu arhīvā datu nav (atmaksa)",
    body: [
      "Labdien!",
      "",
      "Pārbaudījām auto{{#vin}} VIN {{vin}}{{/vin}} - diemžēl Eiropas izsoļu arhīvā par šo auto ierakstu nav.",
      "",
      "{{#karte}}",
      "Maksājums{{#summa}} ({{summa}}){{/summa}} ir atmaksāts pilnā apmērā uz karti, ar kuru veicāt apmaksu.",
      "Nauda kontā parasti ir redzama 1-7 dienu laikā (atkarībā no bankas), bieži jau tajā pašā dienā.",
      "{{/karte}}",
      "{{#atlikums}}",
      "Summu {{summa}} atgriezām Jūsu PROVIN konta atlikumā.",
      "{{/atlikums}}",
      "",
      "Ja auto vēl plānojat pirkt, varam sagatavot pilno PROVIN AUDITU: {{audits_saite}}",
      "",
      "Ja ir jautājumi, rakstiet šeit vai uz info@provin.lv.",
      "",
      WA_SIGN,
    ].join("\n"),
    vars: [VIN, SUMMA, KARTE, ATLIKUMS, AUDITS_SAITE, ZIMOLS],
  },
  {
    id: "email.auction_archive_send.cancelled",
    channel: "email",
    group: GROUP,
    title: "E-pasts: izsoļu arhīva pasūtījums atcelts",
    subject: "PROVIN · Pasūtījums atcelts, nauda atgriezta{{#vin}} · {{vin}}{{/vin}}",
    body: [
      "Labdien!",
      "",
      "Jūsu izsoļu arhīva pasūtījums{{#vin}} (auto VIN {{vin}}){{/vin}} ir atcelts.{{#karte}} Maksājums{{#summa}} ({{summa}}){{/summa}} ir atmaksāts pilnā apmērā uz karti, ar kuru veicāt apmaksu.{{/karte}}{{#atlikums}} Summu {{summa}} atgriezām Jūsu PROVIN konta atlikumā.{{/atlikums}}",
      "",
      "{{#karte}}",
      "Nauda kontā parasti ir redzama 1-7 dienu laikā (atkarībā no bankas), bieži jau tajā pašā dienā.",
      "{{/karte}}",
      "",
      "Ja vēlaties pasūtīt atkārtoti, atbildiet uz šo ziņu.",
      "",
      EMAIL_SIGN,
    ].join("\n"),
    vars: [VIN, SUMMA, KARTE, ATLIKUMS, ZIMOLS],
    htmlKind: "dealer_operator",
  },
  {
    id: "wa.auction_archive_send.cancelled",
    channel: "whatsapp",
    group: GROUP,
    title: "WhatsApp: izsoļu arhīva pasūtījums atcelts",
    body: [
      "Labdien!",
      "",
      "Jūsu izsoļu arhīva pasūtījums{{#vin}} (auto VIN {{vin}}){{/vin}} ir atcelts.{{#karte}} Maksājums{{#summa}} ({{summa}}){{/summa}} ir atmaksāts pilnā apmērā uz karti, ar kuru veicāt apmaksu.{{/karte}}{{#atlikums}} Summu {{summa}} atgriezām Jūsu PROVIN konta atlikumā.{{/atlikums}}",
      "",
      "{{#karte}}",
      "Nauda kontā parasti ir redzama 1-7 dienu laikā (atkarībā no bankas), bieži jau tajā pašā dienā.",
      "{{/karte}}",
      "",
      "Ja vēlaties pasūtīt atkārtoti, rakstiet šeit.",
      "",
      WA_SIGN,
    ].join("\n"),
    vars: [VIN, SUMMA, KARTE, ATLIKUMS, ZIMOLS],
  },
];
