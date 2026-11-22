import { queryOptions, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "@/lib/console.functions";
import type { Role } from "@/lib/engine";

const KEY = "aegis.org";
const subs = new Set<() => void>();
export function setCurrentOrg(id: string) { localStorage.setItem(KEY, id); subs.forEach((f) => f()); }
function useStoredOrg() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => localStorage.getItem(KEY), () => null);
}

export function useMe() {
  const fn = useServerFn(getMe);
  return useQuery({ queryKey: ["me"], queryFn: () => fn() });
}

/** Current organization (validated against the user's memberships) + role in it. */
export function useOrg() {
  const me = useMe();
  const stored = useStoredOrg();
  const orgs = me.data?.orgs ?? [];
  const org = orgs.find((o) => o.id === stored) ?? orgs[0] ?? null;
  const roles: Role[] = org ? [org.role] : [];
  return { me, orgs, org, orgId: org?.id ?? null, roles, isLoading: me.isLoading };
}

export const eventsQuery = (orgId: string) => queryOptions({
  queryKey: ["events", orgId],
  queryFn: async () => {
    const { data, error } = await supabase.from("events").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return data;
  },
  refetchInterval: 4000,
});
export const policiesQuery = (orgId: string) => queryOptions({
  queryKey: ["policies", orgId],
  queryFn: async () => {
    const { data, error } = await supabase.from("policies").select("*").eq("org_id", orgId).order("created_at");
    if (error) throw error;
    return data;
  },
});
export const receiptsQuery = (orgId: string) => queryOptions({
  queryKey: ["receipts", orgId],
  queryFn: async () => {
    const { data, error } = await supabase.from("receipts").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return data;
  },
  refetchInterval: 6000,
});
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
