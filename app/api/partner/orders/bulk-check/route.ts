import { NextResponse } from "next/server";
import { resolveActiveB2bPartner } from "@/lib/b2b-partner-auth";
import {
  capBulkVinTokens,
  classifyBulkVinTokens,
  splitVinPaste,
  summarizeBulkVinKinds,
} from "@/lib/b2b-partner-bulk-vin";
import { parseSpreadsheetFirstColumn } from "@/lib/b2b-partner-bulk-vin-xlsx";
import { findPartnerVinOrdersMap } from "@/lib/b2b-partner-vin-dedup";
import {
  BULK_CHECK_MAX_PASTE_TOKENS,
  BULK_CHECK_MAX_TEXT_CHARS,
  readJsonBodyLimited,
  REQUEST_BODY_LIMIT_PARTNER_BULK_CHECK_JSON_BYTES,
} from "@/lib/read-request-body-limited";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILE_MAX = 1_000_000;

async function readInput(req: Request): Promise<
  { ok: true; text: string; fileTokens: string[]; parseOnly: boolean } | { ok: false; error: string; status: number }
> {
  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("multipart/form-data")) {
    const form = await req.formData();
    const text = String(form.get("text") ?? "").slice(0, BULK_CHECK_MAX_TEXT_CHARS);
    const parseOnly = form.get("parseOnly") === "1" || form.get("parseOnly") === "true";
    const file = form.get("file");
    let fileTokens: string[] = [];
    if (file && typeof file === "object" && "arrayBuffer" in file && "size" in file) {
      const blob = file as File;
      if (blob.size > 0) {
        const name = (blob.name ?? "").toLowerCase();
        if (blob.size > FILE_MAX) return { ok: false, error: "file_too_large", status: 400 };
        if (name.endsWith(".xls") && !name.endsWith(".xlsx")) {
          return { ok: false, error: "file_type", status: 400 };
        }
        const buf = Buffer.from(await blob.arrayBuffer());
        fileTokens = parseSpreadsheetFirstColumn(buf, blob.name ?? "");
      }
    }
    return { ok: true, text, fileTokens, parseOnly };
  }
  const parsed = await readJsonBodyLimited(req, REQUEST_BODY_LIMIT_PARTNER_BULK_CHECK_JSON_BYTES);
  if (!parsed.ok) {
    if (parsed.reason === "too_large") {
      return { ok: false, error: "payload_too_large", status: 413 };
    }
    return { ok: false, error: "bad_request", status: 400 };
  }
  const raw = parsed.value as { text?: unknown; tokens?: unknown; parseOnly?: unknown };
  const text = typeof raw.text === "string" ? raw.text.slice(0, BULK_CHECK_MAX_TEXT_CHARS) : "";
  const extra = Array.isArray(raw.tokens)
    ? raw.tokens
        .filter((item): item is string => typeof item === "string")
        .flatMap((item) => splitVinPaste(item.slice(0, BULK_CHECK_MAX_TEXT_CHARS)))
    : [];
  return {
    ok: true,
    text,
    fileTokens: extra,
    parseOnly: raw.parseOnly === true,
  };
}

export async function POST(req: Request) {
  const partner = await resolveActiveB2bPartner();
  if (!partner) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const input = await readInput(req);
  if (!input.ok) {
    return NextResponse.json({ error: input.error }, { status: input.status });
  }

  const merged = [...splitVinPaste(input.text), ...input.fileTokens];
  const { tokens, truncated: tokensTruncated } = capBulkVinTokens(merged, BULK_CHECK_MAX_PASTE_TOKENS);
  if (input.parseOnly) {
    return NextResponse.json({
      ok: true,
      tokens,
      ...(tokensTruncated ? { truncated: true } : {}),
    });
  }

  const uniqueForLookup = [...new Set(tokens.map((token) => token.trim()).filter(Boolean))];
  const already = await findPartnerVinOrdersMap({
    partnerId: partner.id,
    vins: uniqueForLookup,
  });
  const classified = classifyBulkVinTokens(tokens, already);
  return NextResponse.json({
    ok: true,
    rows: classified.rows,
    truncated: classified.truncated || tokensTruncated,
    counts: summarizeBulkVinKinds(classified.rows),
  });
}