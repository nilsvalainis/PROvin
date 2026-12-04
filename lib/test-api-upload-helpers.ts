import sharp from "sharp";

const MIN_PDF = Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

let cachedJpeg: Buffer | null = null;

/** Neliels derīgs JPEG (admin foto normalizācijai). */
export async function tinyJpegBytes(): Promise<Buffer> {
  if (cachedJpeg) return cachedJpeg;
  cachedJpeg = await sharp({
    create: { width: 2, height: 2, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
  return cachedJpeg;
}

export function tinyPdfBytes(): Buffer {
  return MIN_PDF;
}

export function fileFromBytes(
  name: string,
  bytes: Buffer | Uint8Array,
  type = "application/octet-stream",
): File {
  const part = Uint8Array.from(bytes);
  return new File([part], name, { type });
}

/** FormData ar vienu failu lauku. */
export function multipart(
  fields: Record<string, string>,
  files: { field?: string; name: string; bytes: Buffer | Uint8Array; type?: string }[],
): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  for (const f of files) {
    form.set(f.field ?? "file", fileFromBytes(f.name, f.bytes, f.type ?? "application/octet-stream"));
  }
  return form;
}

export function postMultipart(url: string, form: FormData): Request {
  return new Request(url, { method: "POST", body: form });
}

/** Reāls fails ar norādītu baitu skaitu (Node File.size = satura garums). */
export function largeFile(name: string, byteLength: number, type = "application/pdf"): File {
  const head = name.toLowerCase().endsWith(".pdf") ? tinyPdfBytes().subarray(0, 8) : Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const buf = Buffer.alloc(byteLength);
  head.copy(buf);
  return new File([Uint8Array.from(buf)], name, { type });
}

const LEAK_RE =
  /(\n\s+at\s|\bnode_modules\b|\/agent\/repos\/|\/app\/api\/|\.tsx?:\d+|stack trace|Error:\s)/i;

export async function readResponseBody(res: Response): Promise<string> {
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    return JSON.stringify(await res.json());
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > 64_000) return `[binary ${buf.byteLength}]`;
  return new TextDecoder().decode(buf);
}

/** Atbildēs nedrīkst būt stack vai absolūtie repo ceļi. */
export function assertNoInternalLeak(body: string, route: string): void {
  if (LEAK_RE.test(body)) {
    throw new Error(`Atbilde no ${route} var nopludināt iekšējo informāciju: ${body.slice(0, 240)}`);
  }
}

export async function expectNoLeak(res: Response, route: string): Promise<void> {
  const clone = res.clone();
  assertNoInternalLeak(await readResponseBody(clone), route);
}