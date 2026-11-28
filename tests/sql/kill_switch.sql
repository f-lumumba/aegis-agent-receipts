-- Rollback-only stop, restore, audit and approval-bypass regression proof.
\set ON_ERROR_STOP on
begin;
insert into public.organizations(id,name) values ('99999999-9999-4999-8999-999999999999','Kill switch regression');
insert into public.org_memberships(org_id,user_id,role) values ('99999999-9999-4999-8999-999999999999','99999999-9999-4999-8999-999999999998','admin');
do $$
declare o uuid := '99999999-9999-4999-8999-999999999999'; u uuid := '99999999-9999-4999-8999-999999999998'; e public.events; pending_id uuid; n int;
begin
  insert into public.events(org_id,agent_id,task,action_type,parsed,risk,risk_level,decision,status,latency_ms)
  values(o,'agt_sandbox_01','Refund $100','payment','{}',50,'medium','approval','pending',1) returning id into pending_id;
  perform public.set_kill_switch(o,'agt_sandbox_01',true,u,'regression@example.com');
  select * into e from public.events where org_id=o and id=pending_id;
  if e.status <> 'denied' or e.decision <> 'block' or e.decided_by <> u then raise exception 'FAIL: stop did not deny pending request with actor'; end if;
  insert into public.events(org_id,agent_id,task,action_type,parsed,risk,risk_level,decision,status,latency_ms)
  values(o,'agt_sandbox_01','SELECT * FROM orders','sql','{}',5,'low','allow','done',1) returning * into e;
  if e.decision <> 'block' or e.result <> 'not executed: kill switch active' then raise exception 'FAIL: new allow bypassed agent stop'; end if;
  insert into public.events(org_id,agent_id,task,action_type,parsed,risk,risk_level,decision,status,latency_ms)
  values(o,'agt_support_12','SELECT * FROM orders','sql','{}',5,'low','allow','done',1) returning * into e;
  if e.decision <> 'allow' then raise exception 'FAIL: agent stop affected another agent'; end if;
  perform public.set_kill_switch(o,NULL,true,u,'regression@example.com');
  perform public.set_kill_switch(o,'agt_sandbox_01',false,u,'regression@example.com');
  insert into public.events(org_id,agent_id,task,action_type,parsed,risk,risk_level,decision,status,latency_ms)
  values(o,'agt_sandbox_01','SELECT * FROM orders','sql','{}',5,'low','allow','done',1) returning * into e;
  if e.decision <> 'block' then raise exception 'FAIL: restoring agent bypassed global stop'; end if;
  perform public.set_kill_switch(o,NULL,false,u,'regression@example.com');
  insert into public.events(org_id,agent_id,task,action_type,parsed,risk,risk_level,decision,status,latency_ms)
  values(o,'agt_sandbox_01','SELECT * FROM orders','sql','{}',5,'low','allow','done',1) returning * into e;
  if e.decision <> 'allow' then raise exception 'FAIL: restore did not resume checks'; end if;
  select count(*) into n from public.events where org_id=o and id=pending_id and status='denied';
  if n <> 1 then raise exception 'FAIL: restore resurrected pending request'; end if;
  select count(*) into n from public.audit_log where org_id=o and action like 'killswitch.%' and actor_id=u;
  if n <> 4 then raise exception 'FAIL: expected audit for every stop/restore, got %', n; end if;
  begin
    perform public.set_kill_switch(o,NULL,true,'99999999-9999-4999-8999-999999999997','forged');
    raise exception 'FAIL: non-admin changed kill switch';
  exception when raise_exception then
    if SQLERRM <> 'Organization administrator required' then raise; end if;
  end;
end $$;
select 'KILL SWITCH: ALL CHECKS PASSED' as result;
rollback;