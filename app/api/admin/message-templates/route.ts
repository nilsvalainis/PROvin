import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { listingPeekTopicId, parseListingPeekCustomInput } from "@/lib/listing-peek-library";
import { LISTING_PEEK_TOPICS } from "@/lib/listing-peek-comment-presets";
import { isListingPeekCustomId, newListingPeekCustomId } from "@/lib/messages/listing-peek-template-defs";
import { readMessageTemplatesDoc, updateMessageTemplatesDoc } from "@/lib/messages/message-templates-store";
import { listMessageTemplates, MESSAGE_TEMPLATE_DEFS } from "@/lib/messages/registry";
import { isTemplateOverridden } from "@/lib/messages/resolve-message";
import type { MessageChannel } from "@/lib/messages/types";

export async function GET(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const channel = url.searchParams.get("channel") as MessageChannel | null;
  const doc = await readMessageTemplatesDoc();
  const templates = listMessageTemplates(channel ?? undefined).map((def) => ({
    ...def,
    overridden: isTemplateOverridden(def.id, doc),
    override: doc.overrides[def.id] ?? null,
  }));
  const custom =
    channel && channel !== "peek"
      ? []
      : Object.entries(doc.custom ?? {})
          .filter(([id, c]) => isListingPeekCustomId(id) && listingPeekTopicId(c?.topic))
          .map(([id, c]) => ({
            id,
            channel: "peek" as const,
            group: LISTING_PEEK_TOPICS.find((t) => t.id === c.topic)!.title,
            title: c.label,
            body: c.body,
            vars: [],
            custom: true,
            overridden: false,
            override: null,
          }));
  return NextResponse.json({
    templates: [...templates, ...custom],
    counts: {
      email: listMessageTemplates("email").length,
      whatsapp: listMessageTemplates("whatsapp").length,
      iriss: listMessageTemplates("iriss").length,
      block: listMessageTemplates("block").length,
      peek: listMessageTemplates("peek").length + custom.length,
      total: MESSAGE_TEMPLATE_DEFS.length,
    },
  });
}

/** Jauns paša teikums ātrajai atbildei. */
export async function POST(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const now = new Date();
  const parsed = parseListingPeekCustomInput(raw ?? {}, now.toISOString(), process.env.ADMIN_USERNAME?.trim() || "admin");
  if (!parsed.ok) return NextResponse.json({ error: "validation", details: parsed.errors }, { status: 400 });
  const id = newListingPeekCustomId(now.getTime());
  await updateMessageTemplatesDoc((doc) => ({ ...doc, custom: { ...doc.custom, [id]: parsed.value } }));
  return NextResponse.json({ ok: true, id, phrase: parsed.value });
}
