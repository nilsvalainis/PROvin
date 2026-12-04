export const INVOICE_PERSIST_ERROR_CODES = [
  "blob_write_failed",
  "disk_write_failed",
  "storage_write_failed",
  "draft_upsert_failed",
  "unpaid_or_missing_order",
  "unknown",
] as const;

export type InvoicePersistErrorCode = (typeof INVOICE_PERSIST_ERROR_CODES)[number];

export type InvoicePersistErrorShape = {
  code: InvoicePersistErrorCode;
  message: string;
};

export class InvoicePersistError extends Error {
  readonly code: InvoicePersistErrorCode;

  constructor(code: InvoicePersistErrorCode, message: string) {
    super(message);
    this.name = "InvoicePersistError";
    this.code = code;
  }

  toJSON(): InvoicePersistErrorShape {
    return { code: this.code, message: this.message };
  }
}

export function invoicePersistErrorFromUnknown(err: unknown): InvoicePersistErrorShape {
  if (err instanceof InvoicePersistError) return err.toJSON();
  if (err instanceof Error) {
    return { code: "unknown", message: err.message.slice(0, 200) };
  }
  return { code: "unknown", message: "unknown" };
}