import { describe, expect, it } from "vitest";
import { parseReceipt, tryParseReceipt } from "./receipt-core";
import { SAMPLES } from "./authenticity-samples";

const receiptText = () => {
  const t = SAMPLES.find((s) => s.id === "receipt-tampered")?.text?.body();
  if (!t) throw new Error("missing receipt fixture");
  return t;
};

describe("receipt text parsing", () => {
  it("accepts a pasted receipt", () => {
    const r = parseReceipt(receiptText());
    expect(r.body.receiptId).toBe("rc_demo_tampered");
    expect(r.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("returns null for text that is not a receipt", () => {
    expect(tryParseReceipt("From: someone@example.com\n\nhello")).toBeNull();
    expect(tryParseReceipt(JSON.stringify({ body: { receiptId: "x" }, hash: "y" }))).toBeNull();
    expect(tryParseReceipt("")).toBeNull();
  });

  it("refuses oversized input instead of parsing it", () => {
    expect(tryParseReceipt(" ".repeat(20_001))).toBeNull();
    expect(() => parseReceipt(" ".repeat(20_001))).toThrow("too large");
  });
});
