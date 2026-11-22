import { queryOptions, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "@/lib/console.functions";

export function useMe() {
  const fn = useServerFn(getMe);
  return useQuery({ queryKey: ["me"], queryFn: () => fn() });
}

export const eventsQuery = queryOptions({
  queryKey: ["events"],
  queryFn: async () => {
    const { data, error } = await supabase.from("events").select("*").order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return data;
  },
  refetchInterval: 4000,
});
export const policiesQuery = queryOptions({
  queryKey: ["policies"],
  queryFn: async () => {
    const { data, error } = await supabase.from("policies").select("*").order("created_at");
    if (error) throw error;
    return data;
  },
});
export const receiptsQuery = queryOptions({
  queryKey: ["receipts"],
  queryFn: async () => {
    const { data, error } = await supabase.from("receipts").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return data;
  },
  refetchInterval: 6000,
});
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
