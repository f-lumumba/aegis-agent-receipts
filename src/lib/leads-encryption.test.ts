// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openLead, sealLead } from "./leads-crypto.server";

const lead = {
  name: "Ada Lovelace",
  email: "ada@acme.io",
  company: "Acme Analytics",
  useCase: "Refund agents need a policy gate before they can move money.",
};
const ROW_A = "11111111-1111-1111-1111-111111111111";
const ROW_B = "22222222-2222-2222-2222-222222222222";
const EMPTY = { name: "", email: "", company: "", use_case: "" };

beforeEach(() => {
  // Non-production fixture only. Never read or print the real configured key.
  vi.stubEnv("AEGIS_FIELD_ENCRYPTION_KEY", "test-fixture-not-a-production-key-".repeat(3));
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("demo-request contact details at the field level", () => {
  it("stores AES-256-GCM envelopes instead of the submitted details", async () => {
    const sealed = await sealLead(ROW_A, lead);
    const stored = JSON.stringify(sealed);
    for (const secret of [lead.name, lead.email, lead.company, lead.useCase]) {
      expect(stored).not.toContain(secret);
    }
    for (const column of ["name", "email", "company", "use_case"] as const) {
      const envelope = JSON.parse(sealed[column]);
      expect(envelope.version).toBe(1);
      expect(envelope.algorithm).toBe("AES-256-GCM");
      expect(envelope.keyId).toBe("v1");
    }
  });

  it("decrypts every column back to the submitted value", async () => {
    const sealed = await sealLead(ROW_A, lead);
    expect(await openLead({ id: ROW_A, ...sealed })).toEqual({
      name: lead.name,
      email: lead.email,
      company: lead.company,
      use_case: lead.useCase,
    });
  });

  it("refuses contact details moved to another lead row", async () => {
    const sealed = await sealLead(ROW_A, lead);
    expect(await openLead({ id: ROW_B, ...sealed })).toEqual(EMPTY);
  });

  it("refuses a column moved to another field of the same row", async () => {
    const sealed = await sealLead(ROW_A, lead);
    const swapped = { ...sealed, email: sealed["name"] };
    const opened = await openLead({ id: ROW_A, ...swapped });
    expect(opened.email).not.toBe(lead.email);
    expect(opened.email).toBe("");
  });

  it("keeps rows written before field encryption readable", async () => {
    const opened = await openLead({
      id: ROW_A,
      name: "Legacy Lead",
      email: "old@acme.io",
      company: "Old Co",
      use_case: "plain text row",
    });
    expect(opened.name).toBe("Legacy Lead");
    expect(opened.email).toBe("old@acme.io");
  });

  it("never leaks the encryption key into stored material", async () => {
    const key = process.env["AEGIS_FIELD_ENCRYPTION_KEY"];
    if (!key) throw new Error("Missing test fixture key");
    const stored = JSON.stringify(await sealLead(ROW_A, lead));
    expect(stored).not.toContain(key);
    expect(stored).toContain("keyId");
  });
});
