/**
 * Kurēti, anonimizēti stila paraugi no gatavām PROVIN atskaitēm.
 * Fakti (VIN, km, datumi, EUR, īpašvārdi) ir izņemti — paliek tikai ritms un termini.
 * Atsvaidzina: npm run style:corpus:mine
 */
export type StyleCorpusField =
  | "source"
  | "technical_risks"
  | "inspection"
  | "mileage"
  | "incidents"
  | "summary";

export type StyleCorpusSample = {
  field: StyleCorpusField;
  text: string;
};

export const PROVIN_STYLE_CORPUS_SAMPLES: readonly StyleCorpusSample[] = [
  {
    field: "source",
    text: "Tehnisko apskašu tendence\nAutomašīna vairākas reizes pārbaudi nav izgājusi ar pirmo reizi. Atkārtojas korozija. Eļļas noplūde bija vienu reizi, nākamajā apskatē tās vairs nav.",
  },
  {
    field: "source",
    text: "Zaudējumu ieraksts\nAutoDNA datos ir zaudējumu ieraksts, kura CSDD nav. CarVertical tam pašam laikam norāda valsti, bet ne summu.\n\nSalīdzinājums\nDatums saskan ar dīlera ierakstu. LTAB datos izmaksu nav.",
  },
  {
    field: "technical_risks",
    text: "Pneimatika\nUniversālim aizmugurē ir rūpnīcas pneimatiskā piekare. Šajā vecumā var nolietoties spilveni un kompresors.\n\nKārba\nHidrotransformators ar laiku nolietojas. Veca eļļa to var paātrināt.",
  },
  {
    field: "technical_risks",
    text: "Kārba un divmasu spararats\nJa kārbas eļļa nav mainīta, kārba var nodilt ātrāk. Divmasu spararats ir dārgs mezgls. Par tā nodilumu liecina vibrācijas.\n\nIeplūde\nIeplūdes kolektors un EGR ar laiku aizsērē. Zema dūmainība to pilnībā neizslēdz.",
  },
  {
    field: "inspection",
    text: "Auksts starts\nDzinējs jāiedarbina auksts. Pirmajās sekundēs nedrīkst būt metālisku trokšņu. Jāapskata, vai netek eļļas filtra korpuss.\n\nTesta brauciens\nIeteicams braukt 20-30 minūtes: pilsētā un pa šoseju ar 90-110 km/h. Vienreiz strauji jāpaātrina. Kļūdu lampiņas nedrīkst iedegties.",
  },
  {
    field: "inspection",
    text: "Virsbūve\nRūpīgi jāapskata arkas un sliekšņi. Vietās, kur bijis bojājums, jāizmēra krāsas biezums. Rūsa jāpārbauda arī tad, ja pēdējā apskate ir tīra.\n\nDokumenti\nJālūdz dokumenti par kārbas eļļas maiņu un pneimatiskās piekares remontu.",
  },
  {
    field: "mileage",
    text: "Nobraukums pa gadiem\nNobraukums visos avotos pieaug vienmērīgi. Kritumu nav.\n\nIerakstu biežums\nIeraksti ir regulāri. Temps vairāk atbilst šosejas braucieniem.",
  },
  {
    field: "incidents",
    text: "Zaudējumu apjoms kontekstā\nPremium klasē detaļas ir dārgas. Liela summa vien nenozīmē, ka bojātas nesošās daļas.\n\nAtšķirība starp avotiem\nVienā avotā šis negadījums ir, otrā nav.",
  },
  {
    field: "summary",
    text: "Datos būtiski trūkumi netika konstatēti.\n\nAuto Latvijā reģistrēts pēc ievešanas. Nobraukums pieaug vienmērīgi, un temps visos periodos ir līdzīgs.\n\nBojājumi bija nelieli un skāra tikai virsbūves ārējās daļas.",
  },
];
