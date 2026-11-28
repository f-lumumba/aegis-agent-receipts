import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { assertOrgAccess } from "./tenant-guard";
import { CAN, type Role } from "./engine";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER = "11111111-1111-4111-8111-111111111111";
// User is admin of org A only.
const memberships: { user_id: string; org_id: string; role: Role }[] = [{ user_id: USER, org_id: ORG_A, role: "admin" }];
const fakeDb = {
  from: () => ({ select: () => ({ eq: (_k: string, u: string) => ({ eq: async (_k2: string, o: string) => ({ data: memberships.filter((m) => m.user_id === u && m.org_id === o).map((m) => ({ role: m.role })), error: null }) }) }) }),
};
const aal2 = { aal: "aal2" };

describe("server tenant guard", () => {
  it("allows an admin acting in their own org", async () => {
    await expect(assertOrgAccess(fakeDb, USER, aal2, ORG_A, CAN.editPolicies)).resolves.toEqual(["admin"]);
  });
  for (const [name, check] of Object.entries(CAN)) {
    it(`rejects ${name} in another organization`, async () => {
      await expect(assertOrgAccess(fakeDb, USER, aal2, ORG_B, check)).rejects.toThrow("not a member of this organization");
    });
  }
  it("rejects sessions without two-step verification", async () => {
    await expect(assertOrgAccess(fakeDb, USER, { aal: "aal1" }, ORG_A, CAN.runTasks)).rejects.toThrow("Two-step");
  });
  it("rejects malformed org ids", async () => {
    await expect(assertOrgAccess(fakeDb, USER, aal2, "' or 1=1 --", CAN.runTasks)).rejects.toThrow("Invalid organization");
  });
});

describe("every server write is org-scoped", () => {
  const src = readFileSync("src/lib/console.functions.ts", "utf8");
  it("every privileged handler passes the org through the tenant gate", () => {
    const handlers = src.split("createServerFn(").slice(1).filter((h) => h.includes("gate(context"));
    expect(handlers.length).toBeGreaterThanOrEqual(8);
    for (const h of handlers) expect(h).toContain("gate(context as Ctx, data.orgId,");
  });
  it("every admin read/update/delete on tenant tables filters by org_id", () => {
    const tables = ["policies", "events", "receipts", "agent_keys", "org_memberships", "agent_scopes", "authenticity_checks"];
    for (const t of tables) {
      const re = new RegExp(`admin\\.from\\("${t}"\\)\\.(select|update|delete)\\([^;]*`, "g");
      for (const m of src.match(re) ?? []) expect(m, m).toMatch(/org_id/);
    }
  });
  it("every admin insert on tenant tables sets org_id", () => {
    const re = /admin\.from\("(policies|events|receipts|agent_keys|audit_log|org_memberships|agent_scopes|authenticity_checks)"\)\.(insert|upsert)\(\{[^}]*/g;
    const found = src.match(re) ?? [];
    expect(found.length).toBeGreaterThan(0);
    for (const m of found) expect(m, m).toMatch(/org_id/);
  });
  it("scope updates require organization-admin access", () => {
    const handler = src.split("export const saveAgentScope =")[1]?.split("/** Creates")[0];
    expect(handler).toContain("gate(context as Ctx, data.orgId, CAN.manageKeys)");
    expect(CAN.manageKeys(["engineer"])).toBe(false);
    expect(CAN.manageKeys(["viewer"])).toBe(false);
    expect(CAN.manageKeys(["admin"])).toBe(true);
  });
  it("API scope reads use the authenticated key's organization and agent", () => {
    const api = readFileSync("src/routes/api/v1/check.ts", "utf8");
    expect(api).toContain("loadAgentControl(admin, orgId, k.agent_id)");
    const helper = readFileSync("src/lib/agent-control.server.ts", "utf8");
    expect(helper).toContain('.eq("org_id", orgId).eq("agent_id", agentId)');
    expect(helper).toContain('.eq("id", orgId)');
  });
  it("approval actions and settings use authenticated organization guards", () => {
    for (const name of ["decideApproval", "getApproval", "saveApprovalTimeout", "listEvents"]) {
      const handler = src.split(`export const ${name} =`)[1]?.split("export const ")[0];
      expect(handler).toContain(".middleware([requireSupabaseAuth])");
      expect(handler).toContain("gate(context as Ctx, data.orgId,");
    }
    expect(src).toContain('_org: data.orgId, _event: data.eventId, _actor: context.userId');
  });
  it("agent polling cannot read another key's request", () => {
    const api = readFileSync("src/routes/api/v1/check.ts", "utf8");
    expect(api).toContain('.eq("org_id", orgId).eq("key_id", k.id).eq("id", requestId)');
  });
  it("kill switches require confirmed, two-step verified organization admin access", () => {
    const handler = src.split("export const setKillSwitch =")[1]?.split("const newKey")[0];
    expect(handler).toContain(".middleware([requireSupabaseAuth])");
    expect(handler).toContain("i.confirmed !== true");
    expect(handler).toContain("gate(context as Ctx, data.orgId, CAN.manageKeys)");
    expect(handler).toContain("_org: data.orgId");
    expect(CAN.manageKeys(["viewer"])).toBe(false);
    expect(CAN.manageKeys(["engineer"])).toBe(false);
  });
  it("authenticity history is organization-gated, and the database test covers it", () => {
    const save = src.split("export const saveAuthenticityCheck =")[1]?.split("export const ")[0];
    expect(save).toContain(".middleware([requireSupabaseAuth])");
    expect(save).toContain("gate(context as Ctx, data.orgId, CAN.runTasks)");
    const list = src.split("export const listAuthenticityChecks =")[1]?.split("export const ")[0];
    expect(list).toContain(".middleware([requireSupabaseAuth])");
    expect(list).toContain('.eq("org_id", data.orgId)');
    expect(CAN.runTasks(["viewer"])).toBe(false);
    expect(CAN.runTasks(["engineer"])).toBe(true);
    expect(readFileSync("tests/sql/tenant_isolation.sql", "utf8")).toContain("authenticity_checks");
  });
});
