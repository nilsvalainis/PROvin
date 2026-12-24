import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { listingPeekPhraseErrors, parseListingPeekCustomInput } from "@/lib/listing-peek-library";
import { isListingPeekCustomId, isListingPeekTemplateId } from "@/lib/messages/listing-peek-template-defs";
import { appendMessageTemplateHistory, updateMessageTemplatesDoc } from "@/lib/messages/message-templates-store";
import { getMessageTemplateDef } from "@/lib/messages/registry";
import { snapshotOverrideFromDraft, validateMessageOverride } from "@/lib/messages/resolve-message";
import type { MessageTemplateOverride } from "@/lib/messages/types";

type Ctx = { params: Promise<{ id: string }> };

function adminActor(): string {
  return process.env.ADMIN_USERNAME?.trim() || "admin";
}

export async function PUT(req: Request, ctx: Ctx) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { subject?: string; body?: string; label?: string } | null;
  if (!body || typeof body.body !== "string") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const text = body.body;

  if (isListingPeekCustomId(id)) {
    let errors: string[] = [];
    const saved = await updateMessageTemplatesDoc((doc) => {
      const prev = doc.custom?.[id];
      if (!prev) return null;
      const parsed = parseListingPeekCustomInput({ topic: prev.topic, label: body.label ?? prev.label, body: text }, new Date().toISOString(), adminActor());
      errors = parsed.ok ? [] : parsed.errors;
      return parsed.ok ? { ...doc, custom: { ...doc.custom, [id]: parsed.value } } : null;
    });
    if (errors.length) return NextResponse.json({ error: "validation", details: errors }, { status: 400 });
    if (!saved) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  const def = getMessageTemplateDef(id);
  if (!def) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const validation = validateMessageOverride(id, { subject: body.subject, body: text });
  const errors = [...(validation.ok ? [] : validation.errors), ...(isListingPeekTemplateId(id) ? listingPeekPhraseErrors(text, def.body) : [])];
  if (errors.length) {
    return NextResponse.json({ error: "validation", details: errors }, { status: 400 });
  }

  const snapshot = snapshotOverrideFromDraft({ subject: body.subject, body: text }, adminActor());
  let prev: MessageTemplateOverride | undefined;
  await updateMessageTemplatesDoc((doc) => {
    prev = doc.overrides[id];
    return { ...doc, overrides: { ...doc.overrides, [id]: snapshot } };
  });
  if (prev) await appendMessageTemplateHistory(id, prev);
  return NextResponse.json({ ok: true, override: snapshot });
}

/** Dzēš tikai paša pieliktu teikumu; koda šablonus atjauno ar `reset`. */
export async function DELETE(_req: Request, ctx: Ctx) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  if (!isListingPeekCustomId(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const saved = await updateMessageTemplatesDoc((doc) => {
    if (!doc.custom?.[id]) return null;
    const custom = { ...doc.custom };
    delete custom[id];
    return { ...doc, custom };
  });
  if (!saved) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
