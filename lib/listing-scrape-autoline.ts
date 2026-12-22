/**
 * autoline (autoline.lv / .info / .ee u.c., kravas un komercauto) sludinājuma lapa.
 * Vispārīgais parsētājs tajā neatrod parametrus (nav `dt/dd`), datumu («Ievietošanas datums: šodien») un bildes,
 * un bez norādīta nobraukuma par km uzskatītu attālumu («7581 km no jums»).
 * Tīra loģika bez tīkla.
 */

export type AutolineListingFields = {
  options: { label: string; value: string }[];
  /** dd.mm.gggg - pirmā ievietošana. */
  postedDate: string | null;
  km: string | null;
  photoCount: number | null;
};

export function isAutolineHost(hostname: string): boolean {
  return /^(?:[\w-]+\.)*autoline(?:[\w-]*)\.[a-z.]{2,8}$/i.test(hostname.trim());
}

/** Sludinājuma kods saitē un bildēs: «…--26121409033015908400», sākas ar GGMMDDHHMM. */
function listingCode(url: string): string {
  return /--(\d{16,24})(?:[?#/]|$)/.exec(url)?.[1] ?? "";
}

/**
 * Ievietošanas datums no koda. Lapas «Ievietošanas datums» ir pēdējā atjaunošana (jūlijā ievietotam sludinājumam
 * decembrī rāda «šodien»), tāpēc dienas platformā no tā būtu nepareizas.
 */
function dateFromCode(code: string, now: Date): string | null {
  const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(code);
  if (!m) return null;
  const [y, mo, d, h, min] = m.slice(1).map(Number) as [number, number, number, number, number];
  if (h > 23 || min > 59) return null;
  const at = new Date(Date.UTC(2000 + y, mo - 1, d));
  if (at.getUTCMonth() !== mo - 1 || at.getUTCDate() !== d) return null;
  // Kods nākotnē (vairāk par diennakti - laika joslas) nav datums.
  if (at.getTime() > now.getTime() + 24 * 3600_000) return null;
  return `${m[3]}.${m[2]}.20${m[1]}`;
}

export function parseAutolineListing(
  html: string,
  url: string,
  toText: (fragment: string) => string,
  now: Date = new Date(),
): AutolineListingFields {
  const code = listingCode(url);
  const out: AutolineListingFields = { options: [], postedDate: dateFromCode(code, now), km: null, photoCount: null };

  // Tikai šī sludinājuma parametri: no galvenā bloka līdz apraksta / līdzīgo sludinājumu daļai.
  const start = html.search(/<div\b[^>]*\bdata-id=["']main["']/i);
  if (start >= 0) {
    const rest = html.slice(start);
    const end = rest.search(/class=["'][^"']*\b(?:sf-texts|sf-comments|sales-list-item|similar)/i);
    const area = end > 0 ? rest.slice(0, end) : rest;
    const seen = new Set<string>();
    const add = (label: string, value: string) => {
      const key = label.toLowerCase();
      if (!label || !value || value.length > 400 || seen.has(key) || out.options.length >= 60) return;
      seen.add(key);
      out.options.push({ label, value });
    };
    let title = "";
    /** Atzīmes bez vērtības («Kondicionieris») krāj zem bloka virsraksta kā ss.lv aprīkojumu. */
    let ticks: string[] = [];
    const flush = () => {
      if (ticks.length > 0) add(title || "Aprīkojums", ticks.join(", "));
      ticks = [];
    };
    const re =
      /<strong\b[^>]*class=["'][^"']*\btitle\b[^"']*["'][^>]*>([\s\S]*?)<\/strong>|<span\b[^>]*class=["'][^"']*\bfield\b[^"']*["'][^>]*>([\s\S]*?)<\/span>\s*<span\b[^>]*class=["'][^"']*\bvalue\b[^"']*["'][^>]*>([\s\S]*?)<\/span>\s*<\/div>/gi;
    for (const m of area.matchAll(re)) {
      if (m[1] != null) {
        flush();
        title = toText(m[1]);
        continue;
      }
      const label = toText(m[2] ?? "").replace(/:\s*$/, "").trim();
      const value = toText((m[3] ?? "").replace(/<span\b[^>]*class=["'][^"']*\bloc-distance\b[\s\S]*?<\/span>/gi, " ")).replace(/\s+/g, " ").trim();
      if (!label) continue;
      // «šodien» ir atjaunošana, ne ievietošana - blakus īstajam datumam tas maldinātu.
      if (out.postedDate && /^(?:ievietošanas datums|placed on)$/i.test(label)) continue;
      if (!value) {
        ticks.push(label);
        continue;
      }
      if (/^(?:nobraukums|mileage|пробег|läbisõit|rida|laufleistung|kilometerstand|przebieg)$/i.test(label)) {
        const n = Number.parseInt(value.replace(/\D/g, ""), 10);
        if (/km/i.test(value) && n >= 100) out.km = `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} km`;
      }
      // «Tips» ir gan auto, gan kārbai - otrajam pieliek bloka nosaukumu.
      add(seen.has(label.toLowerCase()) && title ? `${title} - ${label}` : label, value);
    }
    flush();
  }

  if (code) {
    // Bildes ID ir pirms izmēra; līdzīgo sludinājumu bildēm ir cits kods.
    const ids = new Set([...html.matchAll(new RegExp(`---(\\d{10,24})_[a-z]+--${code}\\.`, "gi"))].map((m) => m[1]));
    if (ids.size > 0) out.photoCount = ids.size;
  }
  return out;
}
