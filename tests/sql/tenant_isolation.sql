-- Tenant isolation proof. Runs in one transaction and always rolls back.
-- Fails (raises) if any authenticated user can read or modify another organization's rows.
\set ON_ERROR_STOP on
begin;

-- Simulated tenants use application-owned rows only; never modify managed auth tables.
insert into public.organizations (id, name) values
 ('11111111-1111-4111-8111-111111111111', 'Isolation A'),
 ('22222222-2222-4222-8222-222222222222', 'Isolation B');
insert into public.org_memberships (org_id, user_id, role) values
 ('11111111-1111-4111-8111-111111111111', '11111111-1111-1111-1111-111111111111', 'admin'),
 ('22222222-2222-4222-8222-222222222222', '22222222-2222-2222-2222-222222222222', 'admin');
insert into public.policies (org_id, name, rule)
 select o, 'Isolation policy ' || g, '{"kind":"block_delete_without_where"}'::jsonb
 from unnest(array['11111111-1111-4111-8111-111111111111'::uuid,'22222222-2222-4222-8222-222222222222'::uuid]) o
 cross join generate_series(1,6) g;
insert into public.events (org_id, agent_id, task, action_type, parsed, risk, risk_level, decision, status, latency_ms)
 select o, 'agt_sandbox_01', 'SELECT * FROM orders', 'sql', '{}', 5, 'low', 'allow', 'done', 1
 from unnest(array['11111111-1111-4111-8111-111111111111'::uuid,'22222222-2222-4222-8222-222222222222'::uuid]) o;

create temp table t_ctx as
select (select org_id from public.org_memberships where user_id = '11111111-1111-1111-1111-111111111111') as org_a,
       (select org_id from public.org_memberships where user_id = '22222222-2222-2222-2222-222222222222') as org_b;
grant select on t_ctx to authenticated;

-- Seed one row of every tenant-scoped kind into org B (as the privileged backend would).
insert into public.receipts (org_id, hash, prev_hash, body, signature, public_key)
  select org_b, repeat('b', 64), repeat('0', 64), '{}', 'sig', 'pk' from t_ctx;
insert into public.agent_keys (org_id, agent_id, key_prefix, key_hash)
  select org_b, 'agt_sandbox_01', 'ak_live_b', 'h' from t_ctx;
insert into public.audit_log (org_id, actor_email, action, detail)
  select org_b, 'tenant-b@isolation.test', 'test', 'b-secret' from t_ctx;
insert into public.authenticity_checks (org_id, created_by, file_name, artifact_kind, score, verdict, findings, facts)
  select org_b, '22222222-2222-2222-2222-222222222222', 'b-invoice.pdf', 'pdf', 80, 'forged',
         '[{"id":"pdf.editor","label":"Editing software recorded","severity":"high","weight":22,"detail":"x"}]', '[]' from t_ctx;

-- Act as tenant A's admin with a two-step-verified session.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal2"}', true);

do $$
declare b uuid := (select org_b from t_ctx); a uuid := (select org_a from t_ctx); n int; t text;
begin
  -- Sanity: A can see its own provisioned data (so zero counts below are meaningful).
  select count(*) into n from public.policies where org_id = a;
  if n = 0 then raise exception 'FAIL: tenant A cannot see its own policies (test would be vacuous)'; end if;
  select count(*) into n from public.events where org_id = a;
  if n = 0 then raise exception 'FAIL: tenant A cannot see its own events (test would be vacuous)'; end if;

  -- READ isolation on every tenant-scoped table
  foreach t in array array['policies','events','receipts','agent_keys','audit_log','org_memberships','agent_scopes','authenticity_checks'] loop
    execute format('select count(*) from public.%I where org_id = $1', t) into n using b;
    if n <> 0 then raise exception 'FAIL: tenant A read % row(s) from org B in %', n, t; end if;
  end loop;
  select count(*) into n from public.organizations where id = b;
  if n <> 0 then raise exception 'FAIL: tenant A can read org B in organizations'; end if;
  begin
    update public.organizations set approval_timeout_seconds=30 where id=b;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL: tenant A changed org B approval settings'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.expire_approvals(b,NULL);
    raise exception 'FAIL: authenticated client invoked privileged approval expiry';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_kill_switch(b,NULL,true,auth.uid(),'forged');
    raise exception 'FAIL: authenticated client invoked privileged kill switch';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.organizations set actions_blocked=true where id=b;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL: tenant A stopped organization B'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    update public.agent_scopes set actions_blocked=true where org_id=b;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL: tenant A stopped organization B agents'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.resolve_approval(b,'33333333-3333-4333-8333-333333333333',auth.uid(),'forged',true,'forged reason','forged result');
    raise exception 'FAIL: authenticated client invoked privileged approval resolution';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.profiles where id = '22222222-2222-2222-2222-222222222222';
  if n <> 0 then raise exception 'FAIL: tenant A can read tenant B profile'; end if;

  -- WRITE isolation: insert into org B must be rejected
  foreach t in array array['policies','events','receipts','agent_keys','audit_log','org_memberships','agent_scopes','authenticity_checks'] loop
    begin
      case t
        when 'policies' then insert into public.policies (org_id, name, rule) values (b, 'evil', '{}');
        when 'events' then insert into public.events (org_id, agent_id, task, action_type, parsed, risk, risk_level, decision, status, latency_ms) values (b, 'x', 'x', 'sql', '{}', 0, 'low', 'allow', 'done', 1);
        when 'receipts' then insert into public.receipts (org_id, hash, prev_hash, body, signature, public_key) values (b, repeat('e', 64), repeat('f', 64), '{}', 's', 'p');
        when 'agent_keys' then insert into public.agent_keys (org_id, agent_id, key_prefix, key_hash) values (b, 'evil', 'p', 'h');
        when 'agent_scopes' then insert into public.agent_scopes (org_id, agent_id, scope) values (b, 'agt_sandbox_01', '{}');
        when 'audit_log' then insert into public.audit_log (org_id, action, detail) values (b, 'forged', 'x');
        when 'org_memberships' then insert into public.org_memberships (org_id, user_id, role) values (b, auth.uid(), 'admin');
        when 'authenticity_checks' then insert into public.authenticity_checks (org_id, created_by, file_name, artifact_kind, score, verdict) values (b, auth.uid(), 'evil.pdf', 'pdf', 90, 'forged');
      end case;
      raise exception 'FAIL: tenant A inserted into org B in %', t;
    exception when insufficient_privilege then null; -- expected: RLS / privilege denial
    end;
  end loop;
  begin
    insert into public.organizations (name) values ('evil');
    raise exception 'FAIL: tenant A created an organization directly';
  exception when insufficient_privilege then null;
  end;

  -- UPDATE / DELETE isolation: must affect zero rows or be denied
  foreach t in array array['policies','events','receipts','agent_keys','audit_log','org_memberships','agent_scopes','authenticity_checks'] loop
    begin
      execute format('with u as (update public.%I set org_id = org_id where org_id = $1 returning 1) select count(*) from u', t) into n using b;
      if n <> 0 then raise exception 'FAIL: tenant A updated % row(s) of org B in %', n, t; end if;
    exception when insufficient_privilege then null;
    end;
    begin
      execute format('with d as (delete from public.%I where org_id = $1 returning 1) select count(*) from d', t) into n using b;
      if n <> 0 then raise exception 'FAIL: tenant A deleted % row(s) of org B in %', n, t; end if;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;

-- A session WITHOUT two-step verification sees nothing, even in its own org.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}', true);
do $$
declare n int; t text;
begin
  foreach t in array array['policies','events','receipts','agent_keys','audit_log','agent_scopes','authenticity_checks'] loop
    execute format('select count(*) from public.%I', t) into n;
    if n <> 0 then raise exception 'FAIL: aal1 session read % row(s) from %', n, t; end if;
  end loop;
end $$;

reset role;
-- Confirm org B's seeded rows survived every attempt above.
do $$
declare b uuid := (select org_b from t_ctx); n int;
begin
  select count(*) into n from public.policies where org_id = b and name <> 'evil';
  if n <> 6 then raise exception 'FAIL: org B policies changed (% rows)', n; end if;
  select count(*) into n from public.policies where name = 'evil';
  if n <> 0 then raise exception 'FAIL: forged policy exists'; end if;
  select count(*) into n from public.agent_scopes where org_id = b;
  if n <> 5 then raise exception 'FAIL: organization agent scopes changed (% rows)', n; end if;
  select count(*) into n from public.authenticity_checks where org_id = b;
  if n <> 1 then raise exception 'FAIL: organization authenticity checks changed (% rows)', n; end if;
end $$;

select 'TENANT ISOLATION: ALL CHECKS PASSED' as result;
rollback;
