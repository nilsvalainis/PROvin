import { describe, expect, it } from "vitest";

import {
  CTR_TASK_RECEIVED_SHOW_MS,
  ctrCarLabel,
  ctrCarShort,
  ctrTaskBarRows,
  ctrTaskMarkFromAction,
  ctrTaskView,
  ctrTimeLeftLabel,
  normalizeCtrTaskMark,
  parseCtrTodoRow,
} from "@/lib/checkthisreg-task";
import { serializeAdminOrderTableRows } from "@/lib/serialize-admin-order-table";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const base = { jobStatus: "no_data", make: "Volkswagen", makeModel: "VOLKSWAGEN AMAROK", record: null, mark: null, nowMs: NOW };

describe("ctrTaskView - kad rādīt «Jāpasūta CheckThisReg»", () => {
  it("rāda: dīlera ielase «datu nav» + marka sarakstā + nav PDF + nav atzīmes", () => {
    expect(ctrTaskView(base)).toEqual({ kind: "todo", car: "Volkswagen Amarok" });
  });

  it("nerāda: marka nav sarakstā (make null)", () => {
    expect(ctrTaskView({ ...base, make: null })).toBeNull();
  });

  it("nerāda: dīlera ielasē ir dati / vēl notiek", () => {
    expect(ctrTaskView({ ...base, jobStatus: "done" })).toBeNull();
    expect(ctrTaskView({ ...base, jobStatus: "running" })).toBeNull();
    expect(ctrTaskView({ ...base, jobStatus: null })).toBeNull();
  });

  it("nerāda: admins nospieda «Nav vajadzīgs»", () => {
    expect(ctrTaskView({ ...base, mark: { state: "dismissed", at: "2026-11-28T10:00:00Z" } })).toBeNull();
  });

  it("«Pasūtīts» -> kompakta «Gaida CheckThisReg datus»", () => {
    const v = ctrTaskView({ ...base, mark: { state: "ordered", at: "2026-11-28T10:00:00Z" } });
    expect(v).toEqual({ kind: "waiting", car: "Volkswagen Amarok", orderedAt: "2026-11-28T10:00:00Z" });
  });

  it("«Pasūtīts» paliek redzams arī, ja ielases statuss vēlāk mainās", () => {
    const v = ctrTaskView({ ...base, jobStatus: "done", mark: { state: "ordered", at: "2026-11-28T10:00:00Z" } });
    expect(v?.kind).toBe("waiting");
  });

  it("PDF ar datiem saņemts -> zaļa rinda «dati ievadīti DD.MM.», pēc 3 dienām pazūd", () => {
    const record = { status: "data" as const, at: "2026-11-28T09:30:00Z" };
    const v = ctrTaskView({ ...base, record, mark: { state: "ordered", at: "2026-11-27T10:00:00Z" } });
    expect(v).toEqual({ kind: "received", car: "Volkswagen Amarok", at: record.at, label: "CheckThisReg · dati ievadīti 28.11." });
    expect(ctrTaskView({ ...base, record, nowMs: Date.parse(record.at) + CTR_TASK_RECEIVED_SHOW_MS + 1 })).toBeNull();
  });

  it("CheckThisReg atbildēja «nav datu» vai PDF jāapstrādā ar roku -> uzdevums vairs nav «Jāpasūta»", () => {
    expect(ctrTaskView({ ...base, record: { status: "no_data", at: "2026-11-28T09:30:00Z" } })).toBeNull();
    expect(ctrTaskView({ ...base, record: { status: "manual_needed", at: "2026-11-28T09:30:00Z" } })).toBeNull();
  });
});

describe("atzīmes un darbības", () => {
  it("normalizeCtrTaskMark", () => {
    expect(normalizeCtrTaskMark({ state: "ordered", at: "2026-11-28T10:00:00Z" })).toEqual({ state: "ordered", at: "2026-11-28T10:00:00Z" });
    expect(normalizeCtrTaskMark({})).toBeNull();
    expect(normalizeCtrTaskMark({ state: "x", at: "2026-11-28T10:00:00Z" })).toBeNull();
    expect(normalizeCtrTaskMark({ state: "dismissed", at: "nav" })).toBeNull();
  });

  it("ctrTaskMarkFromAction: ordered / dismissed / clear (atcelšana) / nederīgs", () => {
    const now = new Date("2026-11-28T10:00:00Z");
    expect(ctrTaskMarkFromAction("ordered", now)).toEqual({ state: "ordered", at: now.toISOString() });
    expect(ctrTaskMarkFromAction("dismissed", now)).toEqual({ state: "dismissed", at: now.toISOString() });
    expect(ctrTaskMarkFromAction("clear", now)).toBeNull();
    expect(ctrTaskMarkFromAction("anulēt", now)).toBe("invalid");
  });
});

describe("auto nosaukums", () => {
  it("ctrCarLabel", () => {
    expect(ctrCarLabel("Volkswagen", "VOLKSWAGEN AMAROK")).toBe("Volkswagen Amarok");
    expect(ctrCarLabel("Volkswagen", "VW T-ROC")).toBe("Volkswagen T-Roc");
    expect(ctrCarLabel("BMW", "BMW 530D")).toBe("BMW 530D");
    expect(ctrCarLabel("Mercedes-Benz", "MERCEDES-BENZ C 220")).toBe("Mercedes-Benz C 220");
    expect(ctrCarLabel("Land Rover", "LAND ROVER RANGE ROVER")).toBe("Land Rover Range Rover");
    expect(ctrCarLabel("Renault", null)).toBe("Renault");
  });

  it("ctrCarShort", () => {
    expect(ctrCarShort("Volkswagen Golf")).toBe("VW Golf");
    expect(ctrCarShort("BMW X5")).toBe("BMW X5");
  });
});

describe("pasūtījumu saraksts", () => {
  const rows = [
    { id: "a", created: 1000, ctrTodo: { car: "Volkswagen Golf" } },
    { id: "b", created: 500, ctrTodo: { car: "Volkswagen T-Roc" } },
    { id: "c", created: 800 },
    { id: "d", created: 900, ctrTodo: { car: "BMW X5" }, auditComplete: true },
  ];

  it("josla «Jāpasūta CheckThisReg N»: skaits, steidzamākais pirmais, bez izpildītajiem", () => {
    expect(ctrTaskBarRows(rows).map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("lokāli atzīmēts «Izpildīts» pazūd no joslas; atcelts - atgriežas", () => {
    expect(ctrTaskBarRows(rows, { a: true }).map((r) => r.id)).toEqual(["b"]);
    expect(ctrTaskBarRows(rows, { d: false }).map((r) => r.id)).toEqual(["b", "d", "a"]);
  });

  it("ctrTimeLeftLabel: atlikušās stundas līdz 48 h / kavē", () => {
    const created = Math.floor(NOW / 1000) - 4 * 3600;
    expect(ctrTimeLeftLabel(created, NOW)).toBe("44 h");
    expect(ctrTimeLeftLabel(created - 50 * 3600, NOW)).toBe("kavē 6 h");
  });

  it("serializācija nodod ctrTodo klientam un atmet nederīgu", () => {
    const base = { id: "x", created: 1, amountTotal: 1749, currency: "eur", paymentStatus: "paid", customerEmail: null, vin: null };
    expect(serializeAdminOrderTableRows([{ ...base, ctrTodo: { car: "VW Golf" } }])[0].ctrTodo).toEqual({ car: "VW Golf" });
    expect(serializeAdminOrderTableRows([{ ...base, ctrTodo: { car: "" } }])[0].ctrTodo).toBeUndefined();
    expect(parseCtrTodoRow(null)).toBeNull();
  });
});
