import "server-only";

import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import type { IrissDealerPlate } from "@/lib/iriss-waybill-plates";
import {
  applyCompanyInfo,
  emptyWaybillPapers,
  parseWaybillPapers,
  setPlateCsddUntil,
  setPlateOcta,
  type CompanyInfoReport,
  type WaybillPapersDoc,
} from "@/lib/iriss-waybill-alerts";

const KEY = "papers";
const store = createJsonDocStore<WaybillPapersDoc>({
  blobPrefix: "iriss-waybill-papers/",
  dirName: "iriss-waybill-papers",
  isSafeKey: (key) => key === KEY,
  parse: parseWaybillPapers,
  empty: emptyWaybillPapers,
});

export const readWaybillPapers = () => store.read(KEY);

const change = (fn: (doc: WaybillPapersDoc) => WaybillPapersDoc) =>
  store.update(KEY, (doc) => {
    const next = fn(doc);
    return { value: next, next };
  });

export const saveCompanyInfo = (report: CompanyInfoReport) => change((doc) => applyCompanyInfo(doc, report));

export const savePlatePapers = (plate: IrissDealerPlate, octaUntil: string, octaPolicy: string, csddUntil?: string) =>
  change((doc) => {
    const next = setPlateOcta(doc, plate, octaUntil, octaPolicy);
    return csddUntil === undefined ? next : setPlateCsddUntil(next, plate, csddUntil, Date.now());
  });
