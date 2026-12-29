/**
 * Saīsinātie ātro vērtējumu klienta teksti. Visa tabula «tagad / jauns»: docs/maketi/atrie-vertejumi/sabloni.md
 *
 * IESLĒGT: nomaini `false` uz `true`. Tikai pēc Nila «jā» - tie ir klienta teksti.
 * Iepriekšējie teksti tad paliek pazīstami jau nosūtītajās vēstulēs, operatora labojumi šablonos netiek aiztikti.
 */
export const LISTING_PEEK_SHORT_TEXTS_ON: boolean = false;

export const LISTING_PEEK_SHORT_PHRASES: Readonly<Record<string, string>> = {
  "odometer-labs": "Pieejamie nobraukuma ieraksti izskatās ticami; pilnai pārliecībai vajag arī ārvalstu un dīleru datus.",
  "odometer-japeta": "Latvijā nobraukums ir secīgs, bet auto ievests jau ar lielu nobraukumu, un ārvalstu posms vēl nav pārbaudīts.",
  "odometer-ncsdd":
    "Ārvalstu apskašu nobraukums (EUCARIS) Latvijā būs redzams tikai pēc agregātu numuru salīdzināšanas. Ja pārdevējs to pirms pirkuma neveic, atliek pārbaude starptautiskajos reģistros.",
  "odometer-kritisks": "Nobraukuma ierakstos redzamas iespējamas pretrunas; droši tās apstiprināt var tikai pilna vēstures pārbaude.",
  "odometer-ierobezoti": "Auto vecuma un izcelsmes valsts dēļ pilnu nobraukuma vēsturi ārvalstu reģistros var neizdoties atrast.",
  "odometer-tehniska-pase": "Pirms pasūtījuma palūdziet ārvalsts tehniskās pases foto ar reģistrācijas numuru - tas var dot vairāk datu.",
  "odometer-dilera-dati": "Dīlera servisa ieraksti bieži ļauj atjaunot nobraukuma vēsturi un redzēt apkopju intervālus.",
  "incidents-nav-redzams": "Sākotnējā pārbaudē bojājumu ierakstus neatradām.",
  "incidents-japeta": "Bojājumu vēsturi vērts pārbaudīt rūpīgāk, lai izslēgtu slēptus bojājumus un remontus.",
  "incidents-pazimes": "Auto, iespējams, bijis negadījumā, tāpēc jānoskaidro bojājumi, zaudējumu apmērs un vēsture ārvalstīs.",
  "incidents-butiski": "Dati norāda uz nopietnu negadījumu, tāpēc vērts pārbaudīt remonta apjomu un skartos mezglus.",
  "incidents-octa": "Latvijas OCTA datos atlīdzību pieteikumu nav, bet KASKO un ārvalstu negadījumus tajos neredz.",
  "technical-merens": "Modelis kopumā ir uzticams, bet vājās vietas ir arī tam, tāpēc izšķir konkrētā auto stāvoklis un vēsture.",
  "technical-nianses": "Šim modelim ir zināmas vājās vietas, kurām vērts pievērst uzmanību gan apskatē, gan vēlāk ikdienā.",
  "technical-problematisks": "Šim modelim ir zināmi riski, kas jāņem vērā gan pirms pirkuma, gan pēc tā.",
  "seller-labs": "Pārdevējam ir salīdzinoši laba reputācija, bet pašu auto un tā vēsturi tik un tā vērts pārbaudīt.",
  "seller-neitrals": "Par pārdevēju publiski zināms maz, tāpēc vairāk jāskatās uz paša auto stāvokli un dokumentiem.",
  "seller-jautajumi": "Auto pārdod jau ilgi, cena ir būtiski samazināta, un jautājumus rada arī pārdevēja darbības stils.",
  "seller-risks": "Publiskā informācija par pārdevēju rada jautājumus, kurus vērts noskaidrot pirms darījuma.",
  "photos-tiras": "Sludinājuma bildēs būtiskus redzamus defektus nepamanījām.",
  "photos-lietosanas": "Bildēs redzama tikai norādītajam nobraukumam un vecumam pieļaujama nolietošanās.",
  "photos-maz": "Pēc sludinājuma bildēm virsbūvi un salonu pilnvērtīgi novērtēt nevar.",
  "photos-nianses": "Sludinājuma bildēs ir atsevišķas vietas, kuras klātienē vērts apskatīt īpaši uzmanīgi.",
  "dealer-ir": "Ja auto apkopts pie oficiālā dīlera, tur bieži ir detalizēti ieraksti par apkopēm un remontiem.",
  "dealer-svarigi": "Reizēm tieši dīlera servisa ieraksti precīzi parāda nobraukuma gaitu un apkopju intervālus.",
  "dealer-nezinams": "Vai dīlerim ir dati par šo auto, iepriekš nevar zināt - to parāda tikai konkrēts pieprasījums.",
  "dealer-tikls-nezinams": "Mums ir pieeja starptautiskam dīleru tīklam, bet par šo auto datu tajā var būt maz vai nebūt vispār.",
  "dealer-izsoles-foto": "Šim auto, iespējams, ir ārvalstu izsoļu foto, kurās redzams stāvoklis pirms ievešanas Latvijā.",
  "recommendation-mini": "Iesakām sākt ar PROVIN MINI: sludinājuma, pārdevēja un tehnisko risku analīzi ar konsultāciju.",
  "recommendation-audits": "Pilnai pārbaudei iesakām PROVIN AUDITU: vēstures datubāzes, reģistrus, dīleru datus un izsoļu arhīvu.",
  "recommendation-dilera-dati": "Iesakām sākt ar DĪLERA DATIEM: apkopes un odometra rādījumi; ja datu nebūs, saņemsiet pilnu naudas atmaksu.",
  "recommendation-neiesakam": "Šajā piedāvājumā redzam būtiskus riskus, kurus pirms lēmuma iesakām noskaidrot.",
  "recommendation-neiesakam-ar-turpinajumu": "Šajā piedāvājumā redzam būtiskus riskus; ja turpināt, dariet to tikai ar pilnu skaidrību par tiem.",
};

export const LISTING_PEEK_SHORT_CLOSER =
  "Šis ir sākotnējs vērtējums; PROVIN AUDITS papildus pārbauda nobraukumu, negadījumus, dīleru vēsturi un modeļa riskus.";

export const LISTING_PEEK_SHORT_REMOVED =
  "Sludinājums vairs nav pieejams, tāpēc šo auto novērtēt nevaram. Ja skatāties citu, atbildiet ar saiti vai VIN.";

/** E-pasta beigu aicinājums zem atbildes. */
export const LISTING_PEEK_SHORT_CTA = {
  audits: { title: "Auto vēsturi pirms pirkuma var pārbaudīt ar PROVIN AUDITU.", sub: "Nobraukums, negadījumi, dīleru dati un modeļa riski." },
  dealer: { title: "Servisa vēsturi var pārbaudīt ar oficiālā dīlera datiem.", sub: "Apkopes, remonti un odometra rādījumi." },
} as const;
