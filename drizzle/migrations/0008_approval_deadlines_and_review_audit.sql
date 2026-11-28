ALTER TABLE public.organizations ADD COLUMN approval_timeout_seconds integer NOT NULL DEFAULT 300 CHECK (approval_timeout_seconds BETWEEN 30 AND 86400);
ALTER TABLE public.events ADD COLUMN approval_deadline timestamptz, ADD COLUMN decided_at timestamptz, ADD COLUMN decision_reason text, ADD COLUMN reviewer_email text;
UPDATE public.events e SET approval_deadline=clock_timestamp() + make_interval(secs=>o.approval_timeout_seconds) FROM public.organizations o WHERE e.org_id=o.id AND e.status='pending';
CREATE INDEX events_pending_deadline_idx ON public.events (org_id, approval_deadline) WHERE status='pending';
CREATE FUNCTION public.guard_approval_deadline() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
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
CREATE TRIGGER guard_approval_deadline BEFORE INSERT OR UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.guard_approval_deadline();
CREATE FUNCTION public.audit_approval_decision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF OLD.status='pending' AND NEW.status<>'pending' THEN
  INSERT INTO public.audit_log(org_id,actor_id,actor_email,action,detail) VALUES(NEW.org_id,NEW.decided_by,NEW.reviewer_email,CASE WHEN NEW.decided_by IS NULL THEN 'approval.timed_out' WHEN NEW.decision='allow' THEN 'approval.granted' ELSE 'approval.denied' END,left(NEW.id::text || ' · ' || NEW.agent_id || ' · ' || NEW.decided_at::text || ' · ' || NEW.decision_reason,1000));
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER audit_approval_decision AFTER UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.audit_approval_decision();
CREATE FUNCTION public.expire_approvals(_org uuid,_event uuid DEFAULT NULL) RETURNS SETOF public.events LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 UPDATE public.events SET status='denied' WHERE org_id=_org AND status='pending' AND approval_deadline <= clock_timestamp() AND (_event IS NULL OR id=_event) RETURNING *;
$$;
CREATE FUNCTION public.resolve_approval(_org uuid,_event uuid,_actor uuid,_email text,_approve boolean,_reason text,_result text) RETURNS SETOF public.events LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.has_org_role(_org,_actor,ARRAY['admin','engineer']::public.app_role[]) THEN RAISE EXCEPTION 'Unauthorized reviewer'; END IF;
 IF length(trim(coalesce(_reason,''))) NOT BETWEEN 3 AND 1000 THEN RAISE EXCEPTION 'Review reason required'; END IF;
 RETURN QUERY UPDATE public.events SET status=CASE WHEN _approve THEN 'done' ELSE 'denied' END,decision=CASE WHEN _approve THEN 'allow' ELSE 'block' END,decided_by=_actor,reviewer_email=_email,decision_reason=trim(_reason),result=_result WHERE org_id=_org AND id=_event AND status='pending' RETURNING *;
END $$;
REVOKE ALL ON FUNCTION public.guard_approval_deadline(),public.audit_approval_decision(),public.expire_approvals(uuid,uuid),public.resolve_approval(uuid,uuid,uuid,text,boolean,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expire_approvals(uuid,uuid),public.resolve_approval(uuid,uuid,uuid,text,boolean,text,text) TO service_role;