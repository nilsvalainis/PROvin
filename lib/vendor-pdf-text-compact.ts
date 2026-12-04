/**
 * Vendor PDF teksta (AutoDNA / CarVertical) saīsināšana AI pārbaudes kontekstam (03.12, Nils: FLASH MAX
 * apgalvoja «AutoDNA datos apskates vieta nav norādīta», lai gan PDF bija «Atrašanās vieta Jelgava»).
 *
 * Cēlonis: FLASH MAX noslēguma pārbaude katru avotu apgriež (AutoDNA 5 000 zīmes), bet AutoDNA PDF teksts
 * ir 9-16 tūkst. zīmju, CarVertical 25-100 tūkst. - lielāko daļu aizņem galvenes / kājenes, juridiskie
 * noteikumi, skaidrojumi un grafiku cipari, tāpēc notikumu dati («Transportlīdzekļa vēsture») tika nogriezti.
 *
 * Šeit izmet TIKAI zināmu šablona tekstu (atkārtotas galvenes / kājenes, juridiskos noteikumus,
 * skaidrojumu rindkopas, grafiku ciparu virknes). Faktu rindas (datumi, km, valstis, vietas, statusi
 * «Ieraksti netika atrasti», bojājumi, aprīkojums) paliek.
 */

/** Rinda, kas ir lapas galvene / kājene (abiem avotiem). */
const PAGE_CHROME_RES: readonly RegExp[] = [
  // AutoDNA
  /^Auto\s+V[ēe]stures\s+Atskaite\s+autoDNA\b/i,
  /^P[āa]rbaudiet\s+zi[ņn]ojuma\s+ori[ģg]inalit[āa]ti/i,
  /^Lai\s+p[āa]rbaud[īi]tu\s+p[āa]rskata\s+autentiskumu/i,
  /^[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}/i,
  /^Sken[ēe]t\s+un\s+apskat[īi]t$/i,
  /^zi[ņn]ojumu\s+tie[šs]saist[ēe]$/i,
  // CarVertical
  /^VIN\s+numurs:\s*[A-HJ-NPR-Z0-9]{17}\s*[ĢG][ēe]ner[ēe][šs]anas\s+datums/i,
  /^[ŠS]aj[āa]\s+PDF\s+atskait[ēe]\s+ir\s+iek[ļl]auti/i,
  /^r[ūu]p[ēe]jamies\s+par\s+to,\s+lai\s+PDF/i,
  /^numurs:\s*[0-9a-f]{8}-[0-9a-f]{4}-/i,
  /^Sken[ēe]t,\s+lai\s+ieg[ūu]tu\s+pilno\s+atskaiti$/i,
];

/** CarVertical lapas galvenes bloks («+44 / Datu avoti / … / Šīs atskaites pamatā ir»). */
const CV_PAGE_HEADER_START = /^\+\d{1,3}$/;
const CV_PAGE_HEADER_END = /^[ŠS][īi]s\s+atskaites\s+pamat[āa]\s+ir$/i;

type SkipBlock = {
  start: RegExp;
  /** Pēdējā izmetamā rinda (ieskaitot). Bez `end` - līdz teksta / PDF bloka beigām. */
  end?: RegExp;
  /** Beidz PIRMS šīs rindas (rinda paliek). */
  stopBefore?: RegExp;
  /** Drošības griesti: ne vairāk rindu (ja beigas neatrod - neko neizmet). */
  maxLines: number;
};

const PDF_BLOCK_END_RE = /^=== \/PDF teksts/;

const SKIP_BLOCKS: readonly SkipBlock[] = [
  // AutoDNA: sadaļu skaidrojumi un juridiskā daļa.
  { start: /^[ĪI]ss\s+transportl[īi]dzek[ļl]a\s+v[ēe]stures\s+inform[āa]cijas\s+kopsavilkums/i, end: /^dar[īi]jumu\.$/i, maxLines: 6 },
  { start: /^Sada[ļl]as\s+m[ēe]r[ķk]is:/i, end: /^izmantots\.$/i, maxLines: 40 },
  { start: /^Datu\s+interpret[āa]cijas\s+noteikumi:/i, end: /k[āa]\s+atbalsta\s+r[īi]ks\.$/i, maxLines: 15 },
  { start: /^Noteikumi\s+un\s+nosac[īi]jumi$/i, stopBefore: PDF_BLOCK_END_RE, maxLines: 80 },
  // CarVertical: skaidrojumi, padomi, reitinga skala.
  { start: /^"?Boj[āa]jumu"?\s+sada[ļl]as\s+skaidrojums$/i, stopBefore: /^Augst[āa]k[āa]\s+cena/i, maxLines: 25 },
  { start: /^Noder[īi]gi\s+padomi\s+p[ēe]c\s+atskaites\s+izlas[īi][šs]anas$/i, stopBefore: PDF_BLOCK_END_RE, maxLines: 80 },
  // CarVertical tirgus vērtības grafiks / tabula pa gadiem (nav vēstures fakts; PROVIN cenu vērtē tirgus blokā).
  {
    start: /^GadsTirgus\s+v[ēe]rt[īi]ba$/i,
    end: /^V[ēe]sturisk[āa]s\s+cenas/i,
    stopBefore: /^Tirgus\s+v[ēe]rt[īi]bas\s+papildinform[āa]cija$/i,
    maxLines: 90,
  },
  { start: /^Atruna\.\s+Vairums\s+boj[āa]jumu\s+ierakstu/i, stopBefore: /^Boj[āa]jumi$/i, maxLines: 8 },
  { start: /^veikts\s+remonts,\s+garantijas\s+apkope,\s+diagnostika/i, end: /veicin[āa]ju[šs]i\s+ra[žz]ot[āa]ji\s+vai\s+tre[šs][āa]s\s+puses\.$/i, maxLines: 10 },
];

/** CarVertical laikposma un sadaļu skaidrojuma teikumi (šablons, bez faktiem). */
const CV_EXPLANATION_LINE_RES: readonly RegExp[] = [
  /^[ŠS]im\s+transportl[īi]dzeklim\s+ir\s+fiks[ēe]t/i,
  /^[ŠS][īi]\s+transportl[īi]dzek[ļl]a\s+ra[žz]o[šs]anas\s+gads\s+ir\s+fiks[ēe]ts/i,
  /^Balstoties\s+uz\s+sludin[āa]juma\s+datiem/i,
  /^M[ēe]s\s+atrad[āa]m\s+ierakstu,\s+kas\s+liecina/i,
  /^Ieskaties\s+sada[ļl][āa]\s+"Boj[āa]jumi"/i,
  /^M[ēe]s\s+p[āa]rbaud[īi]j[āa]m,\s+(?:vai|k[āa])\b/i,
  /^L[ūu]k,\s+ko\s+m[ēe]s\s+p[āa]rbaud[īi]j[āa]m:?$/i,
  /^Uzzini,\s+cik\s+liel[āa]\s+m[ēe]r[āa]\s+auto\s+ir\s+vad[īi]ts/i,
  /^Braukts\s+maz[āa]k\s+nek[āa]\s+vid[ēe]ji\s+nov[ēe]rots\./i,
  /^Norm[āa]las\s+izmanto[šs]anas\s+tendence\./i,
  /^Ar\s+sp[ēe]kratu\s+ir\s+braukts\s+vair[āa]k,\s+nek[āa]/i,
  /^Fiks[ēe]ts,\s+ka\s+sp[ēe]krats\s+ilgsto[šs]i\s+nav\s+izmantots\./i,
  /^M[ēe]s\s+pievienoj[āa]m\s+[īi]sus\s+m[āa]ksl[īi]g[āa]\s+intelekta/i,
];

function isChartDigitLine(line: string): boolean {
  return /^\d{1,4}$/.test(line) || /^\d+(?:,\d+)?\s+t[ūu]kst\.$/i.test(line);
}

/** Saīsināts vendor PDF teksts AI kontekstam (faktu rindas paliek, šablons - ārā). */
export function compactVendorPdfTextForAi(text: string): string {
  const src = (text ?? "").replace(/\r\n?/g, "\n");
  if (!src.trim()) return "";
  const lines = src.split("\n");
  const drop = new Array<boolean>(lines.length).fill(false);
  const t = (i: number) => (lines[i] ?? "").replace(/ /g, " ").trim();

  // 1) Zināmie šablona bloki.
  for (let i = 0; i < lines.length; i++) {
    if (drop[i]) continue;
    const line = t(i);
    for (const b of SKIP_BLOCKS) {
      if (!b.start.test(line)) continue;
      let last = -1;
      for (let j = i; j < lines.length && j - i <= b.maxLines; j++) {
        const lj = t(j);
        if (b.stopBefore && j > i && b.stopBefore.test(lj)) {
          last = j - 1;
          break;
        }
        if (b.end && b.end.test(lj)) {
          last = j;
          break;
        }
        if (PDF_BLOCK_END_RE.test(lj)) {
          last = b.end ? -1 : j - 1;
          break;
        }
        if (!b.end && !b.stopBefore && j === lines.length - 1) last = j;
      }
      if (last < 0 && b.stopBefore && !b.end) {
        // Bez beigu rindas līdz teksta beigām (ja griesti pietiek).
        if (lines.length - i <= b.maxLines + 1) last = lines.length - 1;
      }
      if (last >= i) {
        for (let k = i; k <= last; k++) drop[k] = true;
      }
      break;
    }
  }

  // 2) Lapu galvenes / kājenes, CarVertical galvenes bloks, skaidrojuma teikumi + to turpinājuma rindas.
  for (let i = 0; i < lines.length; i++) {
    if (drop[i]) continue;
    const line = t(i);
    if (PAGE_CHROME_RES.some((re) => re.test(line))) {
      drop[i] = true;
      continue;
    }
    if (CV_PAGE_HEADER_START.test(line) && /^Datu\s+avoti$/i.test(t(i + 1))) {
      for (let j = i; j < Math.min(lines.length, i + 8); j++) {
        drop[j] = true;
        if (CV_PAGE_HEADER_END.test(t(j))) break;
      }
      continue;
    }
    if (CV_EXPLANATION_LINE_RES.some((re) => re.test(line))) {
      drop[i] = true;
      // Turpinājuma rindas: mazais sākumburts, līdz teikuma beigām.
      let j = i;
      while (!/[.?!:]$/.test(t(j)) && j + 1 < lines.length && /^[a-zāčēģīķļņšūž(]/.test(t(j + 1))) {
        j++;
        drop[j] = true;
      }
    }
  }

  // 3) Grafiku ciparu virknes (≥ 6 pēc kārtas) - ass iezīmes, ne fakti.
  for (let i = 0; i < lines.length; ) {
    if (drop[i] || !isChartDigitLine(t(i))) {
      i++;
      continue;
    }
    let j = i;
    while (j < lines.length && !drop[j] && isChartDigitLine(t(j))) j++;
    if (j - i >= 6) for (let k = i; k < j; k++) drop[k] = true;
    i = j;
  }

  // 4) Garas atkārtotas rindas (šablons, kas nav sarakstā) - paliek tikai pirmā.
  const seenLong = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    if (drop[i]) continue;
    const line = t(i);
    if (line.length < 40) continue;
    if (seenLong.has(line)) drop[i] = true;
    else seenLong.add(line);
  }

  // 5) CarVertical «Laikposms» (notikumi ar datumu + valsti) ir PDF beigās aiz garā aprīkojuma kodu saraksta -
  //    pārceļ uz PDF bloka sākumu, lai apgriešana to nenogriež.
  const kept: number[] = [];
  for (let i = 0; i < lines.length; i++) if (!drop[i]) kept.push(i);
  const keptText = (k: number) => t(kept[k]!);
  let secStart = -1;
  for (let k = 0; k < kept.length; k++) {
    if (/^Laikposms$/i.test(keptText(k)) && /^Atrad[āa]m\s+\d+\s+ierakst/i.test(keptText(k + 1) ?? "")) {
      secStart = k;
      break;
    }
  }
  let order = kept;
  if (secStart > 0) {
    let secEnd = kept.length;
    for (let k = secStart + 1; k < kept.length; k++) {
      if (PDF_BLOCK_END_RE.test(keptText(k))) {
        secEnd = k;
        break;
      }
    }
    let insertAt = 0;
    for (let k = secStart - 1; k >= 0; k--) {
      if (/^=== PDF teksts/.test(keptText(k))) {
        insertAt = k + 1;
        break;
      }
    }
    const section = kept.slice(secStart, secEnd);
    order = [...kept.slice(0, insertAt), ...section, ...kept.slice(insertAt, secStart), ...kept.slice(secEnd)];
  }

  const out: string[] = [];
  let blank = false;
  for (const i of order) {
    const line = (lines[i] ?? "").trimEnd();
    if (!line.trim()) {
      if (!blank && out.length > 0) out.push("");
      blank = true;
      continue;
    }
    blank = false;
    out.push(line);
  }
  return out.join("\n").trim();
}
