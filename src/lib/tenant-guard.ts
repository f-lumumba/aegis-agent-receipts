import type { Role } from "./engine";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type MembershipReader = {
  from: (t: "org_memberships") => {
    select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => PromiseLike<{ data: { role: Role }[] | null; error: unknown }> } };
  };
};

/** Server-side tenant check: two-step session + membership role in exactly this org. */
export async function assertOrgAccess(supabase: MembershipReader, userId: string, claims: { aal?: unknown } | undefined, orgId: string, check: (r: Role[]) => boolean): Promise<Role[]> {
  if (claims?.aal !== "aal2") throw new Error("Two-step verification required");
  if (!UUID_RE.test(orgId)) throw new Error("Invalid organization");
  const { data, error } = await supabase.from("org_memberships").select("role").eq("user_id", userId).eq("org_id", orgId);
  if (error) throw new Error("Could not load roles");
  const roles = (data ?? []).map((r) => r.role);
  if (!roles.length) throw new Error("Forbidden: not a member of this organization");
  if (!check(roles)) throw new Error("Forbidden: your role does not allow this action");
  return roles;
}
