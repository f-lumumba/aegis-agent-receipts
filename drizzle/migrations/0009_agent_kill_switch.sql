ALTER TABLE public.organizations ADD COLUMN actions_blocked boolean NOT NULL DEFAULT false;
ALTER TABLE public.agent_scopes ADD COLUMN actions_blocked boolean NOT NULL DEFAULT false;
CREATE FUNCTION public.set_kill_switch(_org uuid,_agent text,_blocked boolean,_actor uuid,_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.has_org_role(_org,_actor,ARRAY['admin']::public.app_role[]) THEN RAISE EXCEPTION 'Organization administrator required'; END IF;
 IF _blocked IS NULL THEN RAISE EXCEPTION 'Blocking state required'; END IF;
 PERFORM 1 FROM public.organizations WHERE id=_org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Organization not found'; END IF;
 IF _agent IS NULL THEN UPDATE public.organizations SET actions_blocked=_blocked WHERE id=_org;
 ELSE UPDATE public.agent_scopes SET actions_blocked=_blocked,updated_at=clock_timestamp() WHERE org_id=_org AND agent_id=_agent;
 IF NOT FOUND THEN RAISE EXCEPTION 'Agent not found in organization'; END IF; END IF;
 INSERT INTO public.audit_log(org_id,actor_id,actor_email,action,detail) VALUES(_org,_actor,_email,CASE WHEN _blocked THEN 'killswitch.activated' ELSE 'killswitch.restored' END,coalesce(_agent,'all agents') || ' · ' || clock_timestamp()::text);
 IF _blocked THEN UPDATE public.events SET status='denied',decision='block',decided_by=_actor,reviewer_email=_email,decision_reason='Kill switch activated',result='not executed: kill switch active' WHERE org_id=_org AND status='pending' AND (_agent IS NULL OR agent_id=_agent); END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_kill_switch(uuid,text,boolean,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_kill_switch(uuid,text,boolean,uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.guard_approval_deadline() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ DECLARE org_blocked boolean; agent_blocked boolean; kill_detail text; BEGIN
 SELECT actions_blocked INTO org_blocked FROM public.organizations WHERE id=NEW.org_id FOR SHARE;
 SELECT actions_blocked INTO agent_blocked FROM public.agent_scopes WHERE org_id=NEW.org_id AND agent_id=NEW.agent_id FOR SHARE;
 IF coalesce(org_blocked,false) OR coalesce(agent_blocked,false) THEN
  kill_detail:=CASE WHEN org_blocked THEN 'Kill switch active: all agents blocked' ELSE 'Kill switch active: agent blocked' END;
  IF TG_OP='INSERT' OR (TG_OP='UPDATE' AND OLD.status='pending') THEN
   NEW.decision:='block'; NEW.status:=CASE WHEN TG_OP='INSERT' THEN 'done' ELSE 'denied' END; NEW.result:='not executed: kill switch active';
   NEW.checks:=jsonb_build_array(jsonb_build_object('policyId','kill_switch','name','Kill switch','outcome','fail','effect','block','detail',kill_detail)); NEW.violations:=ARRAY['Kill switch']; NEW.reasons:=ARRAY[kill_detail];
   IF TG_OP='UPDATE' THEN NEW.approval_deadline:=OLD.approval_deadline; NEW.decided_at:=clock_timestamp(); NEW.decision_reason:=kill_detail; NEW.reviewer_email:=coalesce(NEW.reviewer_email,'system'); END IF;
   RETURN NEW;
  END IF;
 END IF;
 IF TG_OP='INSERT' AND NEW.status='pending' THEN
  SELECT clock_timestamp() + make_interval(secs=>approval_timeout_seconds) INTO NEW.approval_deadline FROM public.organizations WHERE id=NEW.org_id;
  IF NEW.approval_deadline IS NULL THEN RAISE EXCEPTION 'Approval requires an organization deadline'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND OLD.status='pending' THEN
  NEW.approval_deadline:=OLD.approval_deadline;
  IF OLD.approval_deadline IS NULL OR OLD.approval_deadline <= clock_timestamp() THEN
   NEW.status:='denied'; NEW.decision:='block'; NEW.result:='not executed: approval timed out'; NEW.decided_by:=NULL; NEW.reviewer_email:='system'; NEW.decided_at:=coalesce(OLD.approval_deadline,clock_timestamp()); NEW.decision_reason:='Approval timeout — denied by default';
  ELSIF NEW.status <> 'pending' THEN
   IF NEW.decided_by IS NULL OR length(trim(coalesce(NEW.decision_reason,''))) NOT BETWEEN 3 AND 1000 THEN RAISE EXCEPTION 'Reviewer and reason required'; END IF;
   NEW.decided_at:=clock_timestamp();
  END IF;
 END IF;
 RETURN NEW;
END $$;