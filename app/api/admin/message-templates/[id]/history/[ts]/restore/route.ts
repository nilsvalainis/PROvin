import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import {
  appendMessageTemplateHistory,
  readMessageTemplateHistoryEntry,
  updateMessageTemplatesDoc,
} from "@/lib/messages/message-templates-store";
import { getMessageTemplateDef } from "@/lib/messages/registry";
import { snapshotOverrideFromDraft, validateMessageOverride } from "@/lib/messages/resolve-message";
import type { MessageTemplateOverride } from "@/lib/messages/types";

type Ctx = { params: Promise<{ id: string; ts: string }> };

function adminActor(): string {
  return process.env.ADMIN_USERNAME?.trim() || "admin";
}

export async function POST(_req: Request, ctx: Ctx) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id, ts: tsRaw } = await ctx.params;
  if (!getMessageTemplateDef(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const ts = Number.parseInt(tsRaw, 10);
  const historical = await readMessageTemplateHistoryEntry(id, ts);
  if (!historical) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const validation = validateMessageOverride(id, { subject: historical.subject, body: historical.body });
  if (!validation.ok) {
    return NextResponse.json({ error: "validation", details: validation.errors }, { status: 400 });
  }

  const override = snapshotOverrideFromDraft({ subject: historical.subject, body: historical.body }, adminActor());
  let prev: MessageTemplateOverride | undefined;
  await updateMessageTemplatesDoc((doc) => {
    prev = doc.overrides[id];
    return { ...doc, overrides: { ...doc.overrides, [id]: override } };
  });
  if (prev) await appendMessageTemplateHistory(id, prev);
  return NextResponse.json({ ok: true, override });
}
