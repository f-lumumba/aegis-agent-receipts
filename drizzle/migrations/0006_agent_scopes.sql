CREATE TABLE public.agent_scopes (
 org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 agent_id text NOT NULL CHECK (agent_id IN ('agt_sandbox_01','agt_billing_07','agt_support_12','agt_dataops_03','agt_devops_21')),
 scope jsonb NOT NULL DEFAULT '{"operations":[],"apis":[],"tables":[],"files":[],"maxSpendUSD":0}'::jsonb CHECK (jsonb_typeof(scope) = 'object'),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (org_id, agent_id)
);
GRANT SELECT ON public.agent_scopes TO authenticated;
GRANT ALL ON public.agent_scopes TO service_role;
ALTER TABLE public.agent_scopes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organization members read scopes" ON public.agent_scopes FOR SELECT TO authenticated USING (public.is_aal2() AND public.is_org_member(org_id, auth.uid()));
INSERT INTO public.agent_scopes (org_id, agent_id) SELECT o.id, a.agent_id FROM public.organizations o CROSS JOIN unnest(ARRAY['agt_sandbox_01','agt_billing_07','agt_support_12','agt_dataops_03','agt_devops_21']) AS a(agent_id);
CREATE FUNCTION public.provision_agent_scopes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
 INSERT INTO public.agent_scopes (org_id, agent_id) SELECT NEW.id, unnest(ARRAY['agt_sandbox_01','agt_billing_07','agt_support_12','agt_dataops_03','agt_devops_21']);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.provision_agent_scopes() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER provision_agent_scopes AFTER INSERT ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.provision_agent_scopes();