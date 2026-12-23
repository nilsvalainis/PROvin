#!/usr/bin/env node
/**
 * Atskaites PDF «drukas svars» (23.12.2026): kas liek printerim domāt un kas rada krāsu ēnas ap tekstu.
 *
 *   node scripts/pdf-druka-merijums.mjs fails.pdf [vēl.pdf ...] [--lapas] [--json] [--bez-laika]
 *
 * Skaita LIETOJUMUS (izpildītos operatorus pa lapām, arī iekš Form XObject), ne tikai objektus failā:
 * alfa < 1, mīkstās maskas (SMask), sajaukšanas režīmi, caurspīdības grupas, gradienti (shading), pattern,
 * attēli (ppi), un teksta krāsas, kas nav R=G=B. Laiks - pdftoppm 300 dpi, PostScript izmērs - pdftops.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFStream, decodePDFRawStream } from "pdf-lib";

/** Satura straumes sadalīšana: operandi + operators. Iegultos attēlus (BI..EI) Skia neraksta. */
function* operators(bytes) {
  const s = Buffer.from(bytes).toString("latin1");
  let i = 0;
  let args = [];
  const ws = /[\s\0]/;
  while (i < s.length) {
    const c = s[i];
    if (ws.test(c)) { i++; continue; }
    if (c === "%") { while (i < s.length && s[i] !== "\n" && s[i] !== "\r") i++; continue; }
    if (c === "(") {
      let depth = 1; let j = i + 1;
      while (j < s.length && depth) { if (s[j] === "\\") j++; else if (s[j] === "(") depth++; else if (s[j] === ")") depth--; j++; }
      args.push("(str)"); i = j; continue;
    }
    if (c === "<" && s[i + 1] !== "<") { const j = s.indexOf(">", i); args.push("<hex>"); i = j + 1; continue; }
    if (c === "<" || c === ">") { i += 2; continue; }
    if (c === "[" || c === "]") { i++; continue; }
    let j = i + 1;
    while (j < s.length && !ws.test(s[j]) && !"/<>[]()%".includes(s[j])) j++;
    const tok = s.slice(i, j);
    i = j;
    if (tok[0] === "/" || /^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)) { args.push(tok); continue; }
    yield { op: tok, args };
    args = [];
  }
}

const hex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
const isNeutral = (rgb) => Math.max(...rgb) - Math.min(...rgb) <= 0.012;

export async function measurePdf(file) {
  const doc = await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false });
  const ctx = doc.context;
  const get = (d, k) => (d instanceof PDFDict ? ctx.lookup(d.get(PDFName.of(k))) : undefined);
  const num = (v) => (v instanceof PDFNumber ? v.asNumber() : undefined);
  const streamBytes = (st) => (st instanceof PDFRawStream ? decodePDFRawStream(st).decode() : st.getContents());

  const pages = doc.getPages().map((page, idx) => {
    const r = { page: idx + 1, alpha: 0, smask: 0, blend: 0, groups: 0, shading: 0, pattern: 0, images: 0, imageSMask: 0, rasterMask: 0, text: {}, coloredText: 0, lightText: 0 };
    const run = (bytes, resources, inherited) => {
      let g = { fill: [0, 0, 0], ...inherited };
      const stack = [];
      const res = (cat, name) => get(get(resources, cat), name.slice(1));
      for (const { op, args } of operators(bytes)) {
        if (op === "q") stack.push({ ...g });
        else if (op === "Q") g = stack.pop() ?? g;
        else if (op === "rg") g.fill = args.slice(-3).map(Number);
        else if (op === "g") g.fill = [Number(args.at(-1)), Number(args.at(-1)), Number(args.at(-1))];
        else if (op === "sc" || op === "scn" || op === "SCN") {
          if (args.at(-1)?.startsWith("/")) {
            const p = res("Pattern", args.at(-1));
            const dict = p instanceof PDFStream ? p.dict : p;
            r.pattern++;
            if (num(get(dict, "PatternType")) === 2) r.shading++;
            else if (p instanceof PDFStream) run(streamBytes(p), get(dict, "Resources"), {});
          } else if (op !== "SCN") {
            const n = args.map(Number);
            g.fill = n.length === 1 ? [n[0], n[0], n[0]] : n.slice(-3);
          }
        } else if (op === "sh") r.shading++;
        else if (op === "gs") {
          const e = res("ExtGState", args.at(-1));
          const ca = num(get(e, "ca")); const CA = num(get(e, "CA"));
          if ((ca !== undefined && ca < 0.999) || (CA !== undefined && CA < 0.999)) r.alpha++;
          const bm = get(e, "BM");
          if (bm && !/Normal|Compatible/.test(String(bm))) r.blend++;
          const sm = get(e, "SMask");
          if (sm instanceof PDFDict) {
            r.smask++;
            const f = get(sm, "G");
            if (f instanceof PDFStream) run(streamBytes(f), get(f.dict, "Resources"), {});
          }
        } else if (op === "Do") {
          const x = res("XObject", args.at(-1));
          if (!(x instanceof PDFStream)) continue;
          if (String(get(x.dict, "Subtype")) === "/Image") {
            r.images++;
            if (get(x.dict, "SMask")) r.imageSMask++;
            if (String(get(x.dict, "ColorSpace")) === "/DeviceGray" && (num(get(x.dict, "Width")) ?? 0) > 1200) r.rasterMask++;
          } else {
            const grp = get(x.dict, "Group");
            if (grp) r.groups++;
            run(streamBytes(x), get(x.dict, "Resources") ?? resources, { fill: g.fill });
          }
        } else if (op === "Tj" || op === "TJ" || op === "'" || op === '"') {
          const h = hex(g.fill);
          r.text[h] = (r.text[h] ?? 0) + 1;
          if (!isNeutral(g.fill)) r.coloredText++;
          else if (g.fill[0] > 0.352 && g.fill[0] < 0.85) r.lightText++;
        }
      }
    };
    const c = ctx.lookup(page.node.get(PDFName.of("Contents")));
    const parts = c instanceof PDFArray ? c.asArray().map((x) => ctx.lookup(x)) : [c];
    run(Buffer.concat(parts.filter(Boolean).flatMap((p) => [Buffer.from(streamBytes(p)), Buffer.from("\n")])), page.node.Resources(), {});
    return r;
  });
  const type3 = ctx.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && String(o.get(PDFName.of("Subtype"))) === "/Type3").length;
  return { file, bytes: fs.statSync(file).size, pages, type3 };
}

function images(file) {
  const out = execFileSync("pdfimages", ["-list", file], { encoding: "utf8" }).split("\n").slice(2).filter(Boolean).map((l) => l.trim().split(/\s+/));
  return out.map((c) => ({ page: +c[0], type: c[2], w: +c[3], h: +c[4], enc: c[8], ppi: Math.min(+c[12], +c[13]) }));
}

function timing(file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-druka-"));
  try {
    const run = (cmd, args) => { const t = process.hrtime.bigint(); execFileSync(cmd, args, { stdio: "ignore" }); return Number(process.hrtime.bigint() - t) / 1e9; };
    // stdout -> /dev/null: mēra renderi, ne disku.
    const ppmSec = run("pdftoppm", ["-r", "300", file]);
    const ps = path.join(dir, "o.ps");
    const psSec = run("pdftops", ["-level3", file, ps]);
    return { ppmSec, psSec, psBytes: fs.statSync(ps).size };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const argv = process.argv.slice(2);
const files = argv.filter((a) => !a.startsWith("--"));
if (files.length) {
  const rows = [];
  for (const f of files) {
    const m = await measurePdf(f);
    const sum = (k) => m.pages.reduce((a, p) => a + p[k], 0);
    const imgs = images(f).filter((i) => i.type === "image");
    const row = {
      fails: path.basename(f), lapas: m.pages.length, KB: Math.round(m.bytes / 1024),
      alfa: sum("alpha"), SMask: sum("smask") + sum("imageSMask"), blend: sum("blend"), grupas: sum("groups"),
      shading: sum("shading"), pattern: sum("pattern"), atteli: sum("images"),
      "ppi>210": imgs.filter((i) => i.ppi > 210).length, type3: m.type3, krasainsTeksts: sum("coloredText"), "teksts <#595959": sum("lightText"),
      ...(argv.includes("--bez-laika") ? {} : (() => { const t = timing(f); return { "300dpi s": +t.ppmSec.toFixed(2), "PS s": +t.psSec.toFixed(2), "PS MB": +(t.psBytes / 1048576).toFixed(1) }; })()),
    };
    rows.push(row);
    if (argv.includes("--lapas")) {
      console.log(f);
      console.table(m.pages.map((p) => ({ lapa: p.page, alfa: p.alpha, SMask: p.smask + p.imageSMask, blend: p.blend, grupas: p.groups, shading: p.shading, pattern: p.pattern, atteli: p.images, krasas: Object.entries(p.text).filter(([h]) => !/^#(..)\1\1$/.test(h)).map(([h, n]) => `${h}x${n}`).join(" ") })));
    }
  }
  if (argv.includes("--json")) console.log(JSON.stringify(rows, null, 1));
  else console.table(rows);
}
