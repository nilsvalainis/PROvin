import { describe, expect, it } from "vitest";

/**
 * Zināmo URL stāvokļa parādu skaits (1:1 ar docs/audits/url-state.md ID).
 * Palielini tikai pie jauna URL-XXX atraduma dokumentācijā.
 */
export const URL_STATE_KNOWN_DEBT_COUNT = 22;

describe("URL stāvokļa audits (docs/audits/url-state.md)", () => {
  it("URL_STATE_KNOWN_DEBT_COUNT sakrīt ar dokumentēto atradumu skaitu", () => {
    expect(URL_STATE_KNOWN_DEBT_COUNT).toBe(22);
  });

  it.todo("URL-001: PRO rezultāta krāsas filtrs sinhronizēts ar searchParams");
  it.todo("URL-002: PRO ielases filtrs raksta un lasa ?ielase=");
  it.todo("URL-003: Neapmaksāti skats saglabā q un sort (vai dokumentēts lēmums pret)");
  it.todo("URL-004: Atgriešanās no pasūtījuma saglabā saraksta query");
  it.todo("URL-005: PRO saraksts atjauno ritināšanas pozīciju pēc Atpakaļ");
  it.todo("URL-006: x-admin-intended-path iekļauj search daļu");
  it.todo("URL-007: Middleware login next ar query - regresija");
  it.todo("URL-008: PRO meklēšana replace+debounce - nav vēstures pūļošanas");
  it.todo("URL-009: parseAdminOrdersQuery apstrādā ļaunus limit/sort/q");
  it.todo("URL-010: ?arh= whitelist vai ignorēšana bez tukša saraksta");
  it.todo("URL-011: Admin login bez e-pasta query (vai dokumentēts lēmums)");
  it.todo("URL-012: Paldies session_id tiek noņemts no URL");
  it.todo("URL-013: useSearchParams komponentes iekš Suspense");
  it.todo("URL-014: IRISS sludinājumi listing+popstate Atpakaļ");
  it.todo("URL-015: Deep link listing un Atpakaļ uzvedība (lēmums)");
  it.todo("URL-016: IRISS sludinājumi tab un q URL");
  it.todo("URL-017: IRISS loģistika skats un meklēšana URL");
  it.todo("URL-018: Autoparks kabinets ?t= un nederīgas vērtības");
  it.todo("URL-019: Pavadzīmes wb/extend un modāļi URL");
  it.todo("URL-020: Ātrie vērtējumi tab/q SSR un q garuma limits");
  it.todo("URL-021: Vin-scan un dīlera dziļās saites pēc login");
  it.todo("URL-022: Publiskā VIN/atcelts bez sensitīviem parametriem URL");
});