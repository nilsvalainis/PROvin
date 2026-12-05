import type { MessageTemplateDef } from "@/lib/messages/types";

export type TemplateEditorRow = MessageTemplateDef & {
  override: { subject?: string; body: string } | null;
};

export function messageTemplateEditorBaseline(row: TemplateEditorRow): { subject: string; body: string } {
  const o = row.override;
  return {
    subject: o?.subject ?? row.subject ?? "",
    body: o?.body ?? row.body,
  };
}

export function messageTemplateEditorDirty(
  row: TemplateEditorRow | null,
  subject: string,
  body: string,
): boolean {
  if (!row) return false;
  const base = messageTemplateEditorBaseline(row);
  return subject !== base.subject || body !== base.body;
}