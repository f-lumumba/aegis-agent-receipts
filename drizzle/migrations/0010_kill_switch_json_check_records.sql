CREATE OR REPLACE FUNCTION public.guard_approval_deadline() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ DECLARE org_blocked boolean; agent_blocked boolean; kill_detail text; BEGIN
 SELECT actions_blocked INTO org_blocked FROM public.organizations WHERE id=NEW.org_id FOR SHARE;
 SELECT actions_blocked INTO agent_blocked FROM public.agent_scopes WHERE org_id=NEW.org_id AND agent_id=NEW.agent_id FOR SHARE;
 IF coalesce(org_blocked,false) OR coalesce(agent_blocked,false) THEN
  kill_detail:=CASE WHEN org_blocked THEN 'Kill switch active: all agents blocked' ELSE 'Kill switch active: agent blocked' END;
  IF TG_OP='INSERT' OR (TG_OP='UPDATE' AND OLD.status='pending') THEN
   NEW.decision:='block'; NEW.status:=CASE WHEN TG_OP='INSERT' THEN 'done' ELSE 'denied' END; NEW.result:='not executed: kill switch active';
   NEW.checks:=jsonb_build_array(jsonb_build_object('policyId','kill_switch','name','Kill switch','outcome','fail','effect','block','detail',kill_detail)); NEW.violations:=jsonb_build_array('Kill switch'); NEW.reasons:=jsonb_build_array(kill_detail);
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