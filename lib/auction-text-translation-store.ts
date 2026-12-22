import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import {
  getOrderDraftBlobConfig,
  getOrderDraftStorageDir,
  isSafeOrderDraftSessionId,
} from "@/lib/admin-order-draft-store";
import {
  auctionTextTranslationKey,
  emptyAuctionTextTranslationsDoc,
  parseAuctionTextTranslationsDoc,
  resolveAuctionTextTranslations,
  type AuctionTextTranslationsDoc,
} from "@/lib/auction-text-translations";
import { translateAuctionArchiveTextsWithModel } from "@/lib/auction-text-translate-ai";
import type { ClientReportLang } from "@/lib/client-report-i18n";

/**
 * Izsoļu aprakstu saglabātie tulkojumi (02.12, Nils): privāts Blob / lokāli disks
 * `auction_text_translations/<sessionId>.json`. Lieto AUDITS PDF (izsoļu kartītes) un «Izsoļu arhīva» PDF -
 * AI tulko tikai to, kas vēl nav saglabāts; adminā redzams oriģināls + tulkojums, labojams.
 */

const DIR = "auction_text_translations";
const rel = (sessionId: string) => `${DIR}/${sessionId}.json`;

function pfx(prefix: string): string {
  return prefix.endsWith("/") ? prefix : `${prefix}/`;
}

function localDir(): string | null {
  const dir = getOrderDraftStorageDir();
  return dir && process.env.VERCEL !== "1" ? dir : null;
}

/** Privāts Blob / lokāls disks - to pašu ceļu lieto arī aprīkojuma nosaukumu kešs. */
export async function readPrivateDraftText(r: string): Promise<string | null> {
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    try {
      const res = await get(`${pfx(blob.prefix)}${r}`, { access: "private", token: blob.token, useCache: false });
      if (res?.statusCode === 200 && res.stream) return await new Response(res.stream).text();
    } catch {
      /* fall through */
    }
  }
  const dir = localDir();
  if (!dir) return null;
  try {
    return await fs.readFile(path.join(dir, r), "utf8");
  } catch {
    return null;
  }
}

export async function writePrivateDraftText(r: string, body: string): Promise<boolean> {
  const blob = getOrderDraftBlobConfig();
  const dir = localDir();
  if (!blob && !dir) return false;
  let blobOk = false;
  let fsOk = false;
  if (blob) {
    try {
      await put(`${pfx(blob.prefix)}${r}`, body, {
        access: "private",
        token: blob.token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
      blobOk = true;
    } catch {
      blobOk = false;
    }
  }
  if (dir) {
    try {
      const dest = path.join(dir, r);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(`${dest}.tmp`, body);
      await fs.rename(`${dest}.tmp`, dest);
      fsOk = true;
    } catch {
      fsOk = false;
    }
  }
  if (process.env.VERCEL === "1") return blobOk;
  return blobOk || fsOk;
}

export async function readAuctionTextTranslations(sessionId: string): Promise<AuctionTextTranslationsDoc> {
  if (!isSafeOrderDraftSessionId(sessionId)) return emptyAuctionTextTranslationsDoc();
  const raw = await readPrivateDraftText(rel(sessionId));
  if (!raw) return emptyAuctionTextTranslationsDoc();
  try {
    return parseAuctionTextTranslationsDoc(JSON.parse(raw));
  } catch {
    return emptyAuctionTextTranslationsDoc();
  }
}

/** Pilna pārrakstīšana (admin labojums / dzēšana). */
export async function writeAuctionTextTranslations(sessionId: string, doc: AuctionTextTranslationsDoc): Promise<boolean> {
  if (!isSafeOrderDraftSessionId(sessionId)) return false;
  return writePrivateDraftText(rel(sessionId), JSON.stringify(parseAuctionTextTranslationsDoc(doc)));
}

/**
 * Jauno AI tulkojumu pievienošana: pirms rakstīšanas vēlreiz nolasa (paralēls AUDITS + arhīva PDF), esošos -
 * īpaši adminā labotos - patur.
 */
async function appendAuctionTextTranslations(sessionId: string, doc: AuctionTextTranslationsDoc): Promise<boolean> {
  const current = await readAuctionTextTranslations(sessionId);
  const have = new Set(current.items.map((i) => auctionTextTranslationKey(i.lang, i.source)));
  const merged: AuctionTextTranslationsDoc = {
    v: 1,
    items: [...current.items, ...doc.items.filter((i) => !have.has(auctionTextTranslationKey(i.lang, i.source)))],
  };
  return writeAuctionTextTranslations(sessionId, merged);
}

/** PDF būvei: saglabātie tulkojumi + trūkstošie caur AI (saglabā uzreiz). Kļūda - tukša karte (oriģināls). */
export async function getOrCreateAuctionTextTranslations(
  sessionId: string,
  texts: readonly string[],
  lang: ClientReportLang,
): Promise<Map<string, string>> {
  if (texts.length === 0) return new Map();
  const { translations } = await resolveAuctionTextTranslations(texts, lang, {
    load: () => readAuctionTextTranslations(sessionId),
    save: (doc) => appendAuctionTextTranslations(sessionId, doc),
    translate: (missing, l) => translateAuctionArchiveTextsWithModel(missing, l),
  });
  return translations;
}
