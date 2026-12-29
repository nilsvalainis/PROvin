import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "msg-templates-"));
const file = path.join(dir, "message_templates/v1.json");
const write = (ids: string[]) =>
  fs.writeFileSync(
    file,
    JSON.stringify({ version: 1, overrides: {}, custom: Object.fromEntries(ids.map((id) => [id, { topic: "seller", label: id, body: "Teksts." }])) }),
  );

describe("šablonu dokumenta lasīšana", () => {
  beforeAll(() => {
    vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", dir);
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    fs.mkdirSync(path.dirname(file), { recursive: true });
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("citā instancē dzēsts teikums ar `fresh` pazūd uzreiz, ne pēc keša termiņa", async () => {
    const { readMessageTemplatesDoc } = await import("@/lib/messages/message-templates-store");
    write(["a", "b"]);
    expect(Object.keys((await readMessageTemplatesDoc()).custom ?? {})).toEqual(["a", "b"]);
    write(["a"]); // cita instance: šīs instances kešs par to nezina
    expect(Object.keys((await readMessageTemplatesDoc({ fresh: true })).custom ?? {})).toEqual(["a"]);
    expect(Object.keys((await readMessageTemplatesDoc()).custom ?? {})).toEqual(["a"]);
  });
});
