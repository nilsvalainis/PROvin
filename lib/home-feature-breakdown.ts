import type { Tp5DesktopHeroFeatureIcon } from "@/lib/test-pricing-5-desktop-hero-features";
import { TP5_KOREA_USA_PUBLIC, TP5_MINI_PUBLIC } from "@/lib/test-pricing-5-mobile";
import {
  TP5_AUDITS_SAMPLE_REPORT_HREF,
  TP5_BUSINESS_SAMPLE_REPORT_HREF,
  TP5_DEALER_SAMPLE_REPORT_HREF,
  TP5_MINI_SAMPLE_REPORT_HREF,
} from "@/lib/test-pricing-5-ui-copy";

/** Icons used on package breakdown cards (extends hero icon set). */
export type HomeFeatureBreakdownIcon =
  | Tp5DesktopHeroFeatureIcon
  | "odometer"
  | "brands"
  | "refund"
  | "auction"
  | "damage";

export type HomeFeatureBreakdownItem = {
  title: string;
  description: string;
  icon: HomeFeatureBreakdownIcon;
};

export type HomeFeatureBreakdownPackageId = "mini" | "audits" | "dealer" | "koreaUsa" | "partner";

export type HomeFeatureBreakdownPackage = {
  id: HomeFeatureBreakdownPackageId;
  title: string;
  goal: string;
  items: HomeFeatureBreakdownItem[];
  /** CTA label on the catalog card. */
  buttonText: string;
  /** Optional PDF sample under the CTA. */
  sampleReportHref?: string;
  /** Optional highlight badge (e.g. „Populārākā izvēle”). */
  badge?: string;
  /** Solid „Jaunums” chip above the tab / section title (same language as hero dealer tab). */
  newBadge?: boolean;
  /** Override checkout href (B2B login, not a priced plan). */
  ctaHref?: string;
};

const MINI_LV: HomeFeatureBreakdownPackage = {
  id: "mini",
  title: "PROVIN MINI",
  buttonText: "PASŪTĪT MINI AUDITU 39,99 €",
  sampleReportHref: TP5_MINI_SAMPLE_REPORT_HREF,
  goal:
    "Sludinājuma un tehnisko datu analīze automašīnām, kas jau tiek ekspluatētas Latvijā. Pārbaude fokusējas uz vietējo vēsturi, pēdējo tehnisko apskašu datiem un publisko reģistru izvērtējumu, nodrošinot uzticamības prognozi un iespējamo risku kopsavilkumu.",
  items: [
    {
      title: "Sludinājuma un tehnisko risku analīze",
      description:
        "Sludinājuma un agregātu izvērtējums. Uzticamības prognoze un ekspluatācijas riski.",
      icon: "listing-analysis",
    },
    {
      title: "Latvijas reģistri & TA vēsture",
      description:
        "Detalizēta Latvijas publisko reģistru datu analīze, tostarp visu tehnisko apskašu vēsture.",
      icon: "eu-registry",
    },
    {
      title: "Ieteikumi klātienes apskatei",
      description:
        "Praktisks kontrolsaraksts un padomi, kam tieši pievērst uzmanību, dodoties skatīties konkrēto auto dzīvē.",
      icon: "inspection-tips",
    },
    {
      title: "Individuāla konsultācija",
      description:
        'Konsultācija pirms klātienes apskates, lai izrunātu visus "par" un "pret" konkrētā auto iegādei.',
      icon: "consultation",
    },
  ],
};

const AUDITS_LV: HomeFeatureBreakdownPackage = {
  id: "audits",
  title: "PROVIN AUDITS",
  badge: "Populārākā izvēle",
  buttonText: "PASŪTĪT PROVIN AUDITU 99,99 €",
  goal:
    "Padziļināta izpēte no ārvalstīm ievestiem auto. Apvieno Latvijas reģistrus un sludinājuma analīzi ar vismaz 2, parasti 3 maksas vēstures pārbaudēm (piemēram, carVertical, autoDNA, oficiālā dīlera dati), izsoļu foto arhīviem un risku analīzi, sniedzot padziļinātu vēstures, nobraukuma un risku izvērtējumu.",
  items: [
    {
      title: "Starptautiska vēstures pārbaude",
      description: "Padziļināta iepriekšējo īpašnieku, reģistrāciju un juridisko statusu analīze.",
      icon: "international",
    },
    {
      title: "carVertical integrācija",
      description:
        "Viena no pamata maksas pārbaudēm. Ja konkrētajam reģionam tā nav piemērota, to aizstājam ar CARFAX vai citu specializētu datubāzi.",
      icon: "carvertical",
    },
    {
      title: "autoDNA integrācija",
      description:
        "Viena no pamata maksas pārbaudēm. Ja autoDNA datu nav, pārbaudām ierakstus citur (piem. CEBIA, CARFAX vai izcelsmes valsts reģistrā).",
      icon: "autodna",
    },
    {
      title: "Oficiālo dīleru servisa dati*",
      description:
        "Detalizēti nobraukuma, apkopju intervālu un remontu dati no autorizētajiem servisiem. *Pieejami noteiktiem ražotājiem un modeļiem.",
      icon: "dealer-data",
    },
    {
      title: "Eiropas izsoļu portālu arhīvi*",
      description:
        "Ieraksti un foto no brīža, kad auto bija bojāts vai pārdots izsolē, ieskaitot bojājumu attēlus pirms remonta. *Pieejami noteiktiem ražotājiem un modeļiem.",
      icon: "auction",
    },
    {
      title: "Oficiālie valstu reģistri",
      description:
        "Vēsturi pārbaudām arī ES valstu oficiālajos reģistros. Citi reģioni - pēc pieprasījuma.",
      icon: "eu-registry",
    },
    {
      title: "Latvijas avoti",
      description:
        "Apdrošinātāju dati, sludinājuma analīze un tehnisko apskašu vēsture.",
      icon: "listing-analysis",
    },
    {
      title: "Padziļināta analīze un riski",
      description:
        "Izvērtējam nobraukumu, bojājumus un pretrunas starp avotiem un dodam norādes klātienes apskatei.",
      icon: "inspection-tips",
    },
    {
      title: "Konsultācija pa tālruni",
      description:
        "Pēc audita apspriežam datus un palīdzam izlemt par nākamo soli - pirkt, pārbaudīt vai atteikties.",
      icon: "consultation",
    },
    {
      title: "Individuāla pieeja",
      description:
        "Sarežģītās situācijās personīgi sazināmies ar valstu reģistriem un iestādēm. To nedara neviena automātiska atskaite.",
      icon: "international",
    },
  ],
  sampleReportHref: TP5_AUDITS_SAMPLE_REPORT_HREF,
};

const DEALER_LV: HomeFeatureBreakdownPackage = {
  id: "dealer",
  title: "DĪLERA DATI",
  buttonText: "PASŪTĪT DĪLERA DATUS 24,99 €",
  goal:
    "Oficiālās dīleru servisa vēstures un ražotāju datubāzu analīze automašīnām. Pārbaude fokusējas uz autorizēto servisu ierakstiem, hronoloģisko nobraukumu, veiktajām apkopēm un izpildītajām kampaņām, nodrošinot maksimālu pārredzamību par auto reālo ekspluatāciju.",
  items: [
    {
      title: "Oficiālā servisa vēsture",
      description:
        "Padziļināta autorizēto servisu apmeklējumu, veikto remontu un apkopes darbu ierakstu analīze.",
      icon: "international",
    },
    {
      title: "Odometra & kampaņu pārbaude",
      description:
        "Nobraukuma hronoloģiskā izsekošana ražotāja sistēmā, kā arī oficiālajā dīlera servisa vēsturē fiksētās izpildītās kampaņas.",
      icon: "odometer",
    },
    {
      title: "Atbalstīto ražotāju sistēmas",
      description:
        "Piekļuve Vācijas premium zīmoliem (BMW, Audi, MB), VAG grupas, VOLVO un citu ražotāju oficiālajiem datiem.",
      icon: "brands",
    },
    {
      title: "100% Naudas atmaksas garantija",
      description:
        "Ja konkrētajam VIN kodam ražotāja oficiālajā datubāzē nav ierakstu, veiksim pilnu pirkuma atmaksu.",
      icon: "refund",
    },
  ],
  sampleReportHref: TP5_DEALER_SAMPLE_REPORT_HREF,
};

const KOREA_USA_LV: HomeFeatureBreakdownPackage = {
  id: "koreaUsa",
  title: "ASV UN KOREJA",
  buttonText: "PASŪTĪT ASV UN KOREJA 19,99 €",
  goal:
    "Pilns auto pārbaudes komplekts ASV un Korejā ekspluatētiem vai no šīm valstīm importētiem transportlīdzekļiem. Pārbaude fokusējas uz oficiālo reģistru ierakstiem, izsoļu vēsturi un vizuālajiem bojājumiem, nodrošinot pilnīgu skaidrību par auto reālo stāvokli pirms tā iegādes vai reģistrācijas.",
  items: [
    {
      title: "Oficiālo reģistru vēsture",
      description:
        "Pieeja apvienotajām ASV un Korejas transportlīdzekļu datubāzēm, kā arī oficiālajiem reģistrācijas (Title) statusiem.",
      icon: "international",
    },
    {
      title: "Izsoļu arhīvs un foto",
      description:
        "ASV (Copart, IAAI) un Korejas izsoļu vēsture ar pievienotiem attēliem pirms auto remonta.",
      icon: "auction",
    },
    {
      title: "Bojājumu un nobraukuma analīze",
      description:
        "Apdrošināšanas gadījumu (salvage / junk ieraksti), avāriju, nobraukuma hronoloģijas un zādzību pārbaude.",
      icon: "damage",
    },
    {
      title: "100% Naudas atmaksas garantija",
      description:
        "Ja ASV un Korejas datubāzēs par konkrēto VIN kodu dati nav pieejami, veiksim pilnu pirkuma atmaksu.",
      icon: "refund",
    },
  ],
};

const MINI_EN: HomeFeatureBreakdownPackage = {
  id: "mini",
  title: "PROVIN MINI",
  buttonText: "ORDER MINI AUDIT €39.99",
  sampleReportHref: TP5_MINI_SAMPLE_REPORT_HREF,
  goal:
    "Listing, technical data and risk analysis for cars that have already spent a longer time on Latvian roads. The check focuses on an in-depth review of local usage, recent roadworthiness inspection history and public registry data. The service delivers a full assessment of the major components, a reliability outlook and a summary of potential running risks.",
  items: [
    {
      title: "Listing and technical risk analysis",
      description:
        "Assessment of the listing and major components. Reliability outlook and running risks.",
      icon: "listing-analysis",
    },
    {
      title: "Latvian registers & inspection history",
      description:
        "Detailed analysis of Latvian public registry data, including the full roadworthiness inspection history.",
      icon: "eu-registry",
    },
    {
      title: "In-person inspection guidance",
      description:
        "A practical checklist and tips on exactly what to look out for when going to see the car in person.",
      icon: "inspection-tips",
    },
    {
      title: "Personal consultation",
      description:
        "A consultation before the in-person viewing to talk through all the pros and cons of buying the specific car.",
      icon: "consultation",
    },
  ],
};

const AUDITS_EN: HomeFeatureBreakdownPackage = {
  id: "audits",
  title: "PROVIN AUDITS",
  badge: "Most popular choice",
  buttonText: "ORDER PROVIN AUDITS €99.99",
  goal:
    "An in-depth investigation of cars imported from abroad. Combines Latvian registers and listing analysis with at least 2, usually 3 paid history checks (for example carVertical, autoDNA, official dealer data), auction photo archives and risk analysis, delivering an in-depth history, mileage and risk assessment.",
  items: [
    {
      title: "International history check",
      description: "In-depth analysis of previous owners, registrations and legal status.",
      icon: "international",
    },
    {
      title: "carVertical integration",
      description:
        "One of the base paid checks. If it does not suit the specific region, we replace it with CARFAX or another specialised database.",
      icon: "carvertical",
    },
    {
      title: "autoDNA integration",
      description:
        "One of the base paid checks. If autoDNA has no data, we check for records elsewhere (e.g. CEBIA, CARFAX or an origin-country register).",
      icon: "autodna",
    },
    {
      title: "Official dealer service data*",
      description:
        "Detailed mileage, service interval and repair data from authorised service centres. *Available for certain manufacturers and models.",
      icon: "dealer-data",
    },
    {
      title: "European auction portal archives*",
      description:
        "Records and photos from the time the car was damaged or sold at auction, including damage photos before repair. *Available for certain manufacturers and models.",
      icon: "auction",
    },
    {
      title: "Official national registers",
      description:
        "We also check the history in official registers of EU countries. Other regions on request.",
      icon: "eu-registry",
    },
    {
      title: "Latvian sources",
      description:
        "Insurer data, listing analysis and roadworthiness inspection history.",
      icon: "listing-analysis",
    },
    {
      title: "In-depth analysis and risks",
      description:
        "We assess mileage, damage and contradictions between sources and give pointers for the in-person inspection.",
      icon: "inspection-tips",
    },
    {
      title: "Phone consultation",
      description:
        "After the audit we go through the data and help you decide on the next step - buy, inspect further or walk away.",
      icon: "consultation",
    },
    {
      title: "Individual approach",
      description:
        "In complex cases we personally contact national registers and authorities. No automated report does this.",
      icon: "international",
    },
  ],
  sampleReportHref: TP5_AUDITS_SAMPLE_REPORT_HREF,
};

const DEALER_EN: HomeFeatureBreakdownPackage = {
  id: "dealer",
  title: "DEALER DATA",
  buttonText: "ORDER DEALER DATA €24.99",
  goal:
    "Official dealer service history and manufacturer database analysis for vehicles. The check focuses on authorised service records, chronological mileage, completed maintenance and completed dealer campaigns, providing maximum transparency into the car's real operating history.",
  items: [
    {
      title: "Official service history",
      description:
        "In-depth analysis of authorised service visits, repairs carried out and maintenance records.",
      icon: "international",
    },
    {
      title: "Odometer & campaign check",
      description:
        "Chronological mileage tracking in the manufacturer system, plus completed dealer campaigns recorded in the official dealer service history.",
      icon: "odometer",
    },
    {
      title: "Supported manufacturer systems",
      description:
        "Access to German premium brands (BMW, Audi, MB), the VAG group, VOLVO and other manufacturers' official data.",
      icon: "brands",
    },
    {
      title: "100% money-back guarantee",
      description:
        "If the manufacturer's official database has no records for the specific VIN, we will issue a full refund.",
      icon: "refund",
    },
  ],
  sampleReportHref: TP5_DEALER_SAMPLE_REPORT_HREF,
};

const KOREA_USA_EN: HomeFeatureBreakdownPackage = {
  id: "koreaUsa",
  title: "USA & KOREA",
  buttonText: "ORDER USA & KOREA €19.99",
  goal:
    "A full vehicle check package for cars used in the USA and Korea or imported from these countries. The check focuses on official registry records, auction history and visual damage, giving complete clarity on the car's real condition before purchase or registration.",
  items: [
    {
      title: "Official registry history",
      description:
        "Access to combined US and Korea vehicle databases, plus official registration (Title) statuses.",
      icon: "international",
    },
    {
      title: "Auction archive and photos",
      description:
        "US (Copart, IAAI) and Korea auction history with attached images from before repairs.",
      icon: "auction",
    },
    {
      title: "Damage and mileage analysis",
      description:
        "Insurance events (salvage / junk records), accidents, mileage chronology and theft checks.",
      icon: "damage",
    },
    {
      title: "100% money-back guarantee",
      description:
        "If no data is available for the specific VIN in US and Korea databases, we will issue a full purchase refund.",
      icon: "refund",
    },
  ],
};

const PARTNER_LV: HomeFeatureBreakdownPackage = {
  id: "partner",
  title: "PROVIN BUSINESS",
  newBadge: true,
  buttonText: "Partneriem",
  ctaHref: "/partneriem",
  sampleReportHref: TP5_BUSINESS_SAMPLE_REPORT_HREF,
  goal:
    "Risinājums izstrādāts auto tirdzniecības uzņēmumiem, lai pirms auto iegādes, pieņemšanas komisijā vai maiņas darījumos pilnībā novērstu riskus, kas saistīti ar koriģētu nobraukumu, slēptiem negadījumiem un neatbilstoši ievērotiem apkopes intervāliem.\n\nAr PROVIN BUSINESS audita atskaiti jūs ne tikai aizsargājat uzņēmumu no zaudējumiem iepirkumos, bet arī pasargājat savu reputāciju. Bieži vien iepriekšējie tirgotāji auto vēsturei nav pievērsuši uzmanību, ir apzināti slēpuši defektus vai pat koriģējuši odometra rādījumus. Pieņemot tādu auto savā klāstā vai kā pirmo iemaksu, atbildība gala pircēja priekšā gulstas uz jūsu uzņēmuma pleciem. Veicot pārbaudi pirms katra darījuma, jūs nodrošināt, ka jūsu zīmols tiek saistīts tikai ar pārbaudītiem un uzticamiem auto.\n\nKlientiem šī atskaite sniedz nepārprotamus pierādījumus par auto faktisko vēsturi, un auto tirdzniecības nozarē tā kļūst par kvalitātes standartu, kas uzskatāmi demonstrē uzņēmuma atbildību un godprātību. Tas stiprina uzticēšanos, paaugstina jūsu piedāvājuma vērtību tirgū un atvieglo lēmuma pieņemšanu jebkurā darījuma veidā.",
  items: [
    {
      title: "Oficiālo dīleru dati",
      description: "Autorizēto servisu ieraksti, apkopes un ražotāja sistēmu dati.",
      icon: "dealer-data",
    },
    {
      title: "carVertical + AutoDNA",
      description: "Starptautiskās maksas datubāzes nobraukumam, negadījumiem un juridiskajam statusam.",
      icon: "carvertical",
    },
    {
      title: "Izcelsmes valsts reģistri",
      description: "Eiropas un ASV publisko reģistru dati, tostarp tehnisko apskašu vēsture.",
      icon: "eu-registry",
    },
    {
      title: "Izsoļu portālu arhīvs",
      description: "Vēsturisko izsoļu ieraksti un bojājumu attēli pirms remonta, kad pieejami.",
      icon: "auction",
    },
  ],
};

const PARTNER_EN: HomeFeatureBreakdownPackage = {
  id: "partner",
  title: "PROVIN BUSINESS",
  newBadge: true,
  buttonText: "For partners",
  ctaHref: "/partneriem",
  sampleReportHref: TP5_BUSINESS_SAMPLE_REPORT_HREF,
  goal:
    "Built for used-car dealers, so that before a purchase, trade-in appraisal or exchange deal you fully remove the risks of rolled-back mileage, hidden accidents and service intervals that were not followed properly.\n\nWith a PROVIN BUSINESS audit report you not only protect your company from buying losses, you also protect your reputation. Previous sellers often paid no attention to the car's history, deliberately concealed defects, or even rolled back the odometer reading. When you add such a car to your stock or accept it as a trade-in, the responsibility to the final buyer falls on your company. By checking every deal before it closes, you make sure your brand is associated only with verified, trustworthy cars.\n\nFor customers, this report provides unambiguous proof of the car's actual history, and in the car trade it becomes a standard of quality that visibly demonstrates the company's responsibility and integrity. It strengthens trust, raises the value of your offer in the market and makes the decision easier in any type of deal.",
  items: [
    {
      title: "Official dealer data",
      description: "Authorised service records, maintenance and manufacturer-system data.",
      icon: "dealer-data",
    },
    {
      title: "carVertical + AutoDNA",
      description: "International paid databases for mileage, accidents and legal status.",
      icon: "carvertical",
    },
    {
      title: "Origin-country registers",
      description: "European and US public registry data, including roadworthiness history.",
      icon: "eu-registry",
    },
    {
      title: "Auction portal archive",
      description: "Historical auction records and pre-repair damage photos when available.",
      icon: "auction",
    },
  ],
};

/** Full catalog for `/pakalpojumi` (extensible to 4-6 services). */
export const HOME_FEATURE_BREAKDOWN_PACKAGES: HomeFeatureBreakdownPackage[] = [
  AUDITS_LV,
  MINI_LV,
  DEALER_LV,
  KOREA_USA_LV,
  PARTNER_LV,
];

const HOME_FEATURE_BREAKDOWN_PACKAGES_EN: HomeFeatureBreakdownPackage[] = [
  AUDITS_EN,
  MINI_EN,
  DEALER_EN,
  KOREA_USA_EN,
  PARTNER_EN,
];

const MINI_DE: HomeFeatureBreakdownPackage = {
  id: "mini",
  title: "PROVIN MINI",
  buttonText: "MINI-AUDIT BESTELLEN 39,99 €",
  sampleReportHref: TP5_MINI_SAMPLE_REPORT_HREF,
  goal:
    "Analyse von Inserat und technischen Daten für Autos, die schon länger in Lettland genutzt werden. Im Mittelpunkt stehen die lokale Historie, aktuelle technische Prüfungen und öffentliche Register. Sie erhalten eine Einschätzung der wichtigsten Baugruppen, eine Zuverlässigkeitsprognose und eine Zusammenfassung möglicher Betriebsrisiken.",
  items: [
    {
      title: "Analyse von Inserat und technischen Risiken",
      description: "Bewertung des Inserats und der zentralen Baugruppen. Zuverlässigkeit und Betriebsrisiken.",
      icon: "listing-analysis",
    },
    {
      title: "Lettische Register und Prüfhistorie",
      description:
        "Ausführliche Analyse lettischer öffentlicher Register, einschließlich der vollständigen Historie der technischen Prüfungen.",
      icon: "eu-registry",
    },
    {
      title: "Hinweise zur Besichtigung vor Ort",
      description: "Eine praktische Checkliste, worauf Sie beim Ansehen des konkreten Autos achten sollten.",
      icon: "inspection-tips",
    },
    {
      title: "Persönliche Beratung",
      description: "Beratung vor der Besichtigung, um alle Vor- und Nachteile des konkreten Kaufs durchzugehen.",
      icon: "consultation",
    },
  ],
};

const AUDITS_DE: HomeFeatureBreakdownPackage = {
  id: "audits",
  title: "PROVIN AUDITS",
  badge: "Beliebteste Wahl",
  buttonText: "PROVIN AUDITS BESTELLEN 99,99 €",
  goal:
    "Eine vertiefte Prüfung für aus dem Ausland importierte Autos. Verbindet lettische Register und Inseratsanalyse mit mindestens 2, in der Regel 3 kostenpflichtigen Historienprüfungen (zum Beispiel carVertical, autoDNA, offizielle Händlerdaten), Auktionsfotoarchiven und Risikoanalyse und liefert eine vertiefte Bewertung von Historie, Laufleistung und Risiken.",
  items: [
    {
      title: "Internationale Fahrzeughistorie",
      description: "Vertiefte Analyse früherer Halter, Zulassungen und des rechtlichen Status.",
      icon: "international",
    },
    {
      title: "carVertical-Anbindung",
      description:
        "Eine der kostenpflichtigen Basisprüfungen. Passt sie nicht zur Region, ersetzen wir sie durch CARFAX oder eine andere spezialisierte Datenbank.",
      icon: "carvertical",
    },
    {
      title: "autoDNA-Anbindung",
      description:
        "Eine der kostenpflichtigen Basisprüfungen. Hat autoDNA keine Daten, suchen wir anderswo (z. B. CEBIA, CARFAX oder Register des Herkunftslandes).",
      icon: "autodna",
    },
    {
      title: "Offizielle Händler-Servicedaten*",
      description:
        "Detaillierte Daten zu Kilometerstand, Wartungsintervallen und Reparaturen aus autorisierten Werkstätten. *Verfügbar für bestimmte Hersteller und Modelle.",
      icon: "dealer-data",
    },
    {
      title: "Archive europäischer Auktionsportale*",
      description:
        "Einträge und Fotos aus der Zeit, als das Auto beschädigt war oder versteigert wurde, einschließlich Schadensfotos vor der Reparatur. *Verfügbar für bestimmte Hersteller und Modelle.",
      icon: "auction",
    },
    {
      title: "Offizielle staatliche Register",
      description:
        "Wir prüfen die Historie auch in offiziellen Registern der EU-Länder. Andere Regionen auf Anfrage.",
      icon: "eu-registry",
    },
    {
      title: "Lettische Quellen",
      description:
        "Versicherungsdaten, Inseratsanalyse und Historie der technischen Prüfungen.",
      icon: "listing-analysis",
    },
    {
      title: "Vertiefte Analyse und Risiken",
      description:
        "Wir bewerten Laufleistung, Schäden und Widersprüche zwischen den Quellen und geben Hinweise für die Besichtigung vor Ort.",
      icon: "inspection-tips",
    },
    {
      title: "Telefonische Beratung",
      description:
        "Nach dem Audit besprechen wir die Daten und helfen beim nächsten Schritt - kaufen, weiter prüfen oder verzichten.",
      icon: "consultation",
    },
    {
      title: "Individuelle Betreuung",
      description:
        "In schwierigen Fällen wenden wir uns persönlich an staatliche Register und Behörden. Das macht kein automatischer Bericht.",
      icon: "international",
    },
  ],
  sampleReportHref: TP5_AUDITS_SAMPLE_REPORT_HREF,
};

const DEALER_DE: HomeFeatureBreakdownPackage = {
  id: "dealer",
  title: "HÄNDLERDATEN",
  buttonText: "HÄNDLERDATEN BESTELLEN 24,99 €",
  goal:
    "Analyse der offiziellen Händler-Servicehistorie und der Herstellerdatenbanken. Die Prüfung konzentriert sich auf autorisierte Serviceeinträge, den chronologischen Kilometerstand, durchgeführte Wartungen und durchgeführte Serviceaktionen und macht die reale Nutzung des Autos nachvollziehbar.",
  items: [
    {
      title: "Offizielle Servicehistorie",
      description: "Vertiefte Analyse autorisierter Werkstattbesuche, Reparaturen und Wartungseinträge.",
      icon: "international",
    },
    {
      title: "Kilometerstand und Serviceaktionen",
      description:
        "Chronologische Laufleistung im Herstellersystem sowie durchgeführte Serviceaktionen aus der offiziellen Händler-Servicehistorie.",
      icon: "odometer",
    },
    {
      title: "Unterstützte Herstellersysteme",
      description:
        "Zugang zu deutschen Premiummarken (BMW, Audi, MB), der VAG-Gruppe, VOLVO und den offiziellen Daten weiterer Hersteller.",
      icon: "brands",
    },
    {
      title: "100 % Geld-zurück-Garantie",
      description:
        "Wenn die offizielle Herstellerdatenbank zur konkreten VIN keine Einträge hat, erstatten wir den vollen Betrag.",
      icon: "refund",
    },
  ],
  sampleReportHref: TP5_DEALER_SAMPLE_REPORT_HREF,
};

const KOREA_USA_DE: HomeFeatureBreakdownPackage = {
  id: "koreaUsa",
  title: "USA UND KOREA",
  buttonText: "BERICHT USA/KOREA BESTELLEN 19,99 €",
  goal:
    "Ein vollständiges Prüfpaket für Autos, die in den USA oder Korea genutzt oder von dort importiert wurden. Im Mittelpunkt stehen amtliche Register, die Auktionshistorie und sichtbare Schäden, damit der reale Zustand vor Kauf oder Zulassung klar ist.",
  items: [
    {
      title: "Einträge der amtlichen Register",
      description: "Zugang zu kombinierten Fahrzeugdatenbanken der USA und Koreas sowie zum offiziellen Title-Status.",
      icon: "international",
    },
    {
      title: "Auktionsarchiv und Fotos",
      description: "Auktionshistorie aus den USA (Copart, IAAI) und Korea mit Bildern von vor der Reparatur.",
      icon: "auction",
    },
    {
      title: "Analyse von Schäden und Laufleistung",
      description: "Versicherungsfälle (Salvage / Junk), Unfälle, Kilometerchronologie und Diebstahlprüfung.",
      icon: "damage",
    },
    {
      title: "100 % Geld-zurück-Garantie",
      description: "Wenn zur konkreten VIN in den Datenbanken der USA und Koreas nichts vorliegt, erstatten wir den vollen Betrag.",
      icon: "refund",
    },
  ],
};

const PARTNER_DE: HomeFeatureBreakdownPackage = {
  id: "partner",
  title: "PROVIN BUSINESS",
  newBadge: true,
  buttonText: "Für Händler",
  ctaHref: "/partneriem",
  sampleReportHref: TP5_BUSINESS_SAMPLE_REPORT_HREF,
  goal:
    "Für Autohändler, damit Sie vor einem Ankauf, einer Inzahlungnahme oder einem Tausch die Risiken von manipuliertem Kilometerstand, verschwiegenen Unfallschäden und versäumten Wartungsintervallen ausschließen.\n\nMit einem PROVIN BUSINESS-Audit schützen Sie das Unternehmen vor Einkaufsverlusten und zugleich Ihren Ruf. Vorbesitzer haben die Historie oft ignoriert, Mängel bewusst verschwiegen oder den Kilometerstand zurückgedreht. Nehmen Sie ein solches Auto in den Bestand oder in Zahlung, liegt die Verantwortung gegenüber dem Endkunden bei Ihrem Unternehmen. Eine Prüfung vor jedem Abschluss sorgt dafür, dass Ihre Marke nur mit geprüften, vertrauenswürdigen Autos verbunden wird.\n\nFür Kunden ist der Bericht ein klarer Nachweis der tatsächlichen Historie. Im Handel wird er zu einem Qualitätsstandard, der Verantwortung und Sorgfalt sichtbar macht. Das stärkt das Vertrauen, hebt den Wert Ihres Angebots und erleichtert die Entscheidung bei jeder Art von Geschäft.",
  items: [
    {
      title: "Daten offizieller Händler",
      description: "Einträge autorisierter Werkstätten, Wartungen und Herstellerdaten.",
      icon: "dealer-data",
    },
    {
      title: "carVertical + AutoDNA",
      description: "Internationale kostenpflichtige Datenbanken zu Laufleistung, Unfällen und rechtlichem Status.",
      icon: "carvertical",
    },
    {
      title: "Register des Herkunftslandes",
      description: "Öffentliche Register aus Europa und den USA, einschließlich der Historie technischer Prüfungen.",
      icon: "eu-registry",
    },
    {
      title: "Archiv der Auktionsportale",
      description: "Historische Auktionseinträge und Schadensfotos vor der Reparatur, soweit vorhanden.",
      icon: "auction",
    },
  ],
};

const MINI_RU: HomeFeatureBreakdownPackage = {
  id: "mini",
  title: "PROVIN MINI",
  buttonText: "ЗАКАЗАТЬ MINI-АУДИТ 39,99 €",
  sampleReportHref: TP5_MINI_SAMPLE_REPORT_HREF,
  goal:
    "Разбор объявления и технических данных для автомобилей, которые уже долго эксплуатируются в Латвии. В центре - местная история, свежие техосмотры и публичные реестры. Вы получаете оценку основных узлов, прогноз надёжности и сводку возможных рисков эксплуатации.",
  items: [
    {
      title: "Разбор объявления и технических рисков",
      description: "Оценка объявления и основных узлов. Прогноз надёжности и риски эксплуатации.",
      icon: "listing-analysis",
    },
    {
      title: "Реестры Латвии и история техосмотров",
      description: "Подробный разбор данных публичных реестров Латвии, включая всю историю техосмотров.",
      icon: "eu-registry",
    },
    {
      title: "Советы для осмотра на месте",
      description: "Практический список: на что смотреть, когда едете смотреть конкретный автомобиль.",
      icon: "inspection-tips",
    },
    {
      title: "Личная консультация",
      description: "Консультация перед осмотром, чтобы разобрать все плюсы и минусы конкретной покупки.",
      icon: "consultation",
    },
  ],
};

const AUDITS_RU: HomeFeatureBreakdownPackage = {
  id: "audits",
  title: "PROVIN AUDITS",
  badge: "Самый популярный выбор",
  buttonText: "ЗАКАЗАТЬ PROVIN AUDITS 99,99 €",
  goal:
    "Углублённая проверка машин, ввезённых из-за рубежа. Соединяет латвийские реестры и анализ объявления с не менее чем 2, обычно 3 платными проверками истории (например, carVertical, autoDNA, данные официального дилера), фотоархивами аукционов и анализом рисков и даёт глубокую оценку истории, пробега и рисков.",
  items: [
    {
      title: "Международная проверка истории",
      description: "Глубокий разбор предыдущих владельцев, регистраций и юридического статуса.",
      icon: "international",
    },
    {
      title: "Интеграция carVertical",
      description: "Одна из базовых платных проверок. Если она не подходит для региона, заменяем её на CARFAX или другую специализированную базу.",
      icon: "carvertical",
    },
    {
      title: "Интеграция autoDNA",
      description: "Одна из базовых платных проверок. Если в autoDNA нет данных, ищем записи в другом месте (например, CEBIA, CARFAX или реестр страны происхождения).",
      icon: "autodna",
    },
    {
      title: "Данные официальных дилеров*",
      description:
        "Подробные данные о пробеге, интервалах обслуживания и ремонтах из авторизованных сервисов. *Доступны для некоторых производителей и моделей.",
      icon: "dealer-data",
    },
    {
      title: "Архивы европейских аукционов*",
      description:
        "Записи и фото с того момента, когда машина была повреждена или продавалась на аукционе, включая фото повреждений до ремонта. *Доступны для некоторых производителей и моделей.",
      icon: "auction",
    },
    {
      title: "Официальные государственные реестры",
      description:
        "Проверяем историю и в официальных реестрах стран ЕС. Другие регионы - по запросу.",
      icon: "eu-registry",
    },
    {
      title: "Латвийские источники",
      description:
        "Данные страховщиков, анализ объявления и история техосмотров.",
      icon: "listing-analysis",
    },
    {
      title: "Глубокий анализ и риски",
      description:
        "Оцениваем пробег, повреждения и противоречия между источниками и даём подсказки для личного осмотра.",
      icon: "inspection-tips",
    },
    {
      title: "Консультация по телефону",
      description:
        "После аудита обсуждаем данные и помогаем решить, что делать дальше - покупать, проверять дальше или отказаться.",
      icon: "consultation",
    },
    {
      title: "Индивидуальный подход",
      description:
        "В сложных случаях лично связываемся с государственными реестрами и учреждениями. Этого не делает ни один автоматический отчёт.",
      icon: "international",
    },
  ],
  sampleReportHref: TP5_AUDITS_SAMPLE_REPORT_HREF,
};

const DEALER_RU: HomeFeatureBreakdownPackage = {
  id: "dealer",
  title: "ДАННЫЕ ДИЛЕРА",
  buttonText: "ЗАКАЗАТЬ ДАННЫЕ ДИЛЕРА 24,99 €",
  goal:
    "Анализ официальной дилерской сервисной истории и баз производителя. Проверка охватывает записи авторизованных сервисов, хронологию пробега, выполненные обслуживания и выполненные сервисные кампании и показывает, как автомобиль реально эксплуатировали.",
  items: [
    {
      title: "Официальная сервисная история",
      description: "Глубокий разбор визитов в авторизованный сервис, ремонтов и записей об обслуживании.",
      icon: "international",
    },
    {
      title: "Одометр и сервисные кампании",
      description:
        "Хронология пробега в системе производителя и выполненные сервисные кампании из официальной дилерской сервисной истории.",
      icon: "odometer",
    },
    {
      title: "Системы поддерживаемых производителей",
      description: "Доступ к немецким премиум-маркам (BMW, Audi, MB), группе VAG, VOLVO и официальным данным других производителей.",
      icon: "brands",
    },
    {
      title: "100 % гарантия возврата денег",
      description: "Если в официальной базе производителя по этому VIN записей нет, вернём полную стоимость.",
      icon: "refund",
    },
  ],
  sampleReportHref: TP5_DEALER_SAMPLE_REPORT_HREF,
};

const KOREA_USA_RU: HomeFeatureBreakdownPackage = {
  id: "koreaUsa",
  title: "США И КОРЕЯ",
  buttonText: "ЗАКАЗАТЬ ОТЧЁТ США / КОРЕЯ 19,99 €",
  goal:
    "Полный пакет проверки для автомобилей, которые эксплуатировались в США или Корее либо ввезены оттуда. В центре - официальные реестры, история аукционов и видимые повреждения, чтобы реальное состояние было ясно до покупки или регистрации.",
  items: [
    {
      title: "Записи официальных реестров",
      description: "Доступ к объединённым базам автомобилей США и Кореи и к официальным статусам Title.",
      icon: "international",
    },
    {
      title: "Архив аукционов и фото",
      description: "История аукционов США (Copart, IAAI) и Кореи с фотографиями до ремонта.",
      icon: "auction",
    },
    {
      title: "Анализ повреждений и пробега",
      description: "Страховые случаи (salvage / junk), ДТП, хронология пробега и проверка на угон.",
      icon: "damage",
    },
    {
      title: "100 % гарантия возврата денег",
      description: "Если по этому VIN в базах США и Кореи данных нет, вернём полную стоимость.",
      icon: "refund",
    },
  ],
};

const PARTNER_RU: HomeFeatureBreakdownPackage = {
  id: "partner",
  title: "PROVIN BUSINESS",
  newBadge: true,
  buttonText: "Для дилеров",
  ctaHref: "/partneriem",
  sampleReportHref: TP5_BUSINESS_SAMPLE_REPORT_HREF,
  goal:
    "Решение для автодилеров: до закупки, приёма в трейд-ин или обмена убрать риски скрученного пробега, скрытых ДТП и пропущенных интервалов обслуживания.\n\nОтчёт PROVIN BUSINESS защищает компанию от убытков на закупке и одновременно бережёт репутацию. Прежние владельцы часто не следили за историей автомобиля, сознательно скрывали дефекты или даже скручивали пробег. Если такой автомобиль попадает в ваш сток или принимается в трейд-ин, ответственность перед конечным покупателем лежит на вашей компании. Проверка перед каждой сделкой связывает ваш бренд только с проверенными и надёжными машинами.\n\nДля клиента отчёт - убедительное подтверждение фактической истории. В торговле он становится стандартом качества и показывает ответственность компании. Это укрепляет доверие, повышает ценность предложения и упрощает решение в любой сделке.",
  items: [
    {
      title: "Данные официальных дилеров",
      description: "Записи авторизованных сервисов, обслуживания и данные систем производителя.",
      icon: "dealer-data",
    },
    {
      title: "carVertical + AutoDNA",
      description: "Международные платные базы по пробегу, ДТП и юридическому статусу.",
      icon: "carvertical",
    },
    {
      title: "Реестры страны происхождения",
      description: "Публичные реестры Европы и США, включая историю техосмотров.",
      icon: "eu-registry",
    },
    {
      title: "Архив аукционных порталов",
      description: "Исторические записи аукционов и фото повреждений до ремонта, когда они доступны.",
      icon: "auction",
    },
  ],
};

const HOME_FEATURE_BREAKDOWN_PACKAGES_DE: HomeFeatureBreakdownPackage[] = [
  AUDITS_DE,
  MINI_DE,
  DEALER_DE,
  KOREA_USA_DE,
  PARTNER_DE,
];

const HOME_FEATURE_BREAKDOWN_PACKAGES_RU: HomeFeatureBreakdownPackage[] = [
  AUDITS_RU,
  MINI_RU,
  DEALER_RU,
  KOREA_USA_RU,
  PARTNER_RU,
];

export function catalogPackageAnchorId(id: HomeFeatureBreakdownPackageId): string {
  return `pakalpojums-${id}`;
}

/** Locale-aware catalog packages. Unknown locales stay Latvian. */
export function getHomeFeatureBreakdownPackages(locale?: string): HomeFeatureBreakdownPackage[] {
  const all =
    locale === "en"
      ? HOME_FEATURE_BREAKDOWN_PACKAGES_EN
      : locale === "de"
        ? HOME_FEATURE_BREAKDOWN_PACKAGES_DE
        : locale === "ru"
          ? HOME_FEATURE_BREAKDOWN_PACKAGES_RU
          : HOME_FEATURE_BREAKDOWN_PACKAGES;
  return all.filter(
    (pkg) => (pkg.id !== "koreaUsa" || TP5_KOREA_USA_PUBLIC) && (pkg.id !== "mini" || TP5_MINI_PUBLIC),
  );
}

/** Alias for catalog page clarity. */
export function getCatalogFeatureBreakdownPackages(
  locale?: string,
): HomeFeatureBreakdownPackage[] {
  return getHomeFeatureBreakdownPackages(locale);
}
