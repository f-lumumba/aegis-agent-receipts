import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { approvalExpired, effectiveApprovalStatus, validateApprovalTimeout, validateReviewReason, approvalLinks, slackApprovalPayload, DEFAULT_APPROVAL_TIMEOUT_SECONDS } from "./engine";
const deadline = "2026-11-28T05:00:00Z", now = Date.parse(deadline);
describe("approval safety rules", () => {
  it("defaults to a configurable five-minute timeout", () => { expect(DEFAULT_APPROVAL_TIMEOUT_SECONDS).toBe(300); expect(validateApprovalTimeout(600)).toBe(600); });
  it("rejects invalid timeouts", () => { for (const n of [0, 29, 86401, Infinity, 30.5, "300"]) expect(validateApprovalTimeout(n)).toBeNull(); });
  it("keeps a request waiting only before its deadline", () => { expect(approvalExpired(deadline, now - 1)).toBe(false); });
  it("denies by default at the exact deadline", () => { expect(effectiveApprovalStatus({ status: "pending", approval_deadline: deadline }, now)).toBe("denied"); });
  it("denies missing or invalid deadlines", () => { expect(approvalExpired(null, now)).toBe(true); expect(approvalExpired("invalid", now)).toBe(true); });
  it("preserves a timely completed approval", () => { expect(effectiveApprovalStatus({ status: "done", approval_deadline: deadline }, now + 1)).toBe("done"); });
  it("requires a non-empty review reason", () => { expect(validateReviewReason(" ")).toBeNull(); expect(validateReviewReason("a".repeat(1001))).toBeNull(); expect(validateReviewReason("  Verified refund request  ")).toBe("Verified refund request"); });
  it("alert buttons lead to a review page, not an unauthenticated mutation", () => {
    const links = approvalLinks("https://aegis.example", "org-a", "request-a");
    expect(new URL(links.approve).pathname).toBe("/approvals/request-a"); expect(new URL(links.approve).searchParams.get("choice")).toBe("approve");
    expect(new URL(links.deny).searchParams.get("choice")).toBe("deny"); expect(new URL(links.review).searchParams.get("orgId")).toBe("org-a");
  });
  it("Slack placeholder has authenticated review links and no request secrets", () => {
    const links = approvalLinks("https://aegis.example", "org-a", "request-a"), payload = slackApprovalPayload("support-bot", 50, deadline, links);
    const json = JSON.stringify(payload); expect(json).toContain(links.approve); expect(json).toContain(links.deny); expect(json).not.toContain("ak_live_");
  });
  it("database resolution checks organization role and serializes pending decisions", () => {
    const sql = readFileSync("drizzle/migrations/0008_approval_deadlines_and_review_audit.sql", "utf8");
    expect(sql).toContain("public.has_org_role(_org,_actor"); expect(sql).toContain("org_id=_org AND id=_event AND status='pending'");
    expect(sql).toContain("OLD.approval_deadline <= clock_timestamp()"); expect(sql).toContain("NEW.decided_by:=NULL"); expect(sql).toContain("approval.timed_out");
  });
});