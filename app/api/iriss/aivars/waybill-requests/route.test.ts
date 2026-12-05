import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_AIVARS_TOKEN, bearer } from "@/lib/test-incoming-route-helpers";

const readDoc = vi.fn(async () => ({ requests: [] }));

vi.mock("@/lib/iriss-waybill-requests-store", () => ({
  readWaybillRequestsDoc: () => readDoc(),
}));
vi.mock("@/lib/iriss-ttr-control-store", () => ({
  readTtrControlDoc: async () => null,
  noteWaybillWorkerHeartbeat: async () => undefined,
}));
vi.mock("@/lib/iriss-waybill-auto-server", () => ({
  autoWaybillLiveNow: async () => false,
  busyWaybillPlatesNow: async () => () => false,
}));
vi.mock("@/lib/iriss-waybill-csdd-plates-store", () => ({ readCsddPlatesDocSafe: async () => null }));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ readIrissPavadzimesCached: async () => [] }));

import { GET } from "./route";

const URL = "https://www.provin.lv/api/iriss/aivars/waybill-requests";

describe("GET /api/iriss/aivars/waybill-requests", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    readDoc.mockClear();
  });

  it("bez IRISS_AIVARS_API_TOKEN - 503", async () => {
    vi.stubEnv("IRISS_AIVARS_API_TOKEN", "");
    expect((await GET(new Request(URL, { headers: { authorization: bearer(FAKE_AIVARS_TOKEN) } }))).status).toBe(503);
    expect(readDoc).not.toHaveBeenCalled();
  });

  it("nepareizs Bearer - 401", async () => {
    vi.stubEnv("IRISS_AIVARS_API_TOKEN", FAKE_AIVARS_TOKEN);
    expect((await GET(new Request(URL, { headers: { authorization: bearer("wrong-aivars-token16") } }))).status).toBe(401);
    expect(readDoc).not.toHaveBeenCalled();
  });

  it("derīgs tokens - 200 un rinda nolasīta", async () => {
    vi.stubEnv("IRISS_AIVARS_API_TOKEN", FAKE_AIVARS_TOKEN);
    const res = await GET(new Request(URL, { headers: { authorization: bearer(FAKE_AIVARS_TOKEN) } }));
    expect(res.status).toBe(200);
    expect(readDoc).toHaveBeenCalledOnce();
  });
});