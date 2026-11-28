import { createServerOnlyFn } from "@tanstack/react-start";
import { decryptField, encryptField } from "./field-encryption.server";

/** Contact details submitted through "Book a demo" are sealed before they are written. */
const SEALED_COLUMNS = ["name", "email", "company", "use_case"] as const;
export type SealedColumn = (typeof SEALED_COLUMNS)[number];

export interface LeadPlaintext {
  name: string;
  email: string;
  company: string;
  useCase: string;
}

export type SealedLead = Record<SealedColumn, string>;

/** Bind every column to this platform, table, row and field so ciphertext cannot be swapped. */
function fieldContext(rowId: string, field: string) {
  return { scope: "platform", table: "leads", rowId, field };
}

/** Returns JSON AES-256-GCM envelopes; no plaintext leaves this function. */
export const sealLead = createServerOnlyFn(async (rowId: string, lead: LeadPlaintext): Promise<SealedLead> => {
  const values: Record<SealedColumn, string> = {
    name: lead.name,
    email: lead.email,
    company: lead.company,
    use_case: lead.useCase,
  };
  const sealed = {} as SealedLead;
  for (const column of SEALED_COLUMNS) {
    const envelope = await encryptField(values[column], fieldContext(rowId, column));
    sealed[column] = JSON.stringify(envelope);
  }
  return sealed;
});

/** Server-only read path. Envelopes are decrypted here and nowhere else. */
export const openLead = createServerOnlyFn(async (row: {
  id: string;
  name: unknown;
  email: unknown;
  company: unknown;
  use_case: unknown;
}): Promise<SealedLead> => {
  const opened = {} as SealedLead;
  for (const column of SEALED_COLUMNS) {
    const raw = row[column];
    if (typeof raw !== "string") {
      opened[column] = "";
      continue;
    }
    const looksSealed = raw.trimStart().startsWith("{");
    if (!looksSealed) {
      // Rows written before field encryption stay readable.
      opened[column] = raw;
      continue;
    }
    try {
      opened[column] = await decryptField(JSON.parse(raw), fieldContext(row.id, column));
    } catch {
      opened[column] = "";
    }
  }
  return opened;
});
