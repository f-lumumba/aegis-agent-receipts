create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  created_by uuid,
  created_at timestamptz not null default now()
);
grant select on public.organizations to authenticated;
grant all on public.organizations to service_role;
alter table public.organizations enable row level security;

create table public.org_memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index on public.org_memberships (user_id);
grant select on public.org_memberships to authenticated;
grant all on public.org_memberships to service_role;
alter table public.org_memberships enable row level security;

create or replace function public.is_org_member(_org uuid, _user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_memberships where org_id = _org and user_id = _user)
$$;
create or replace function public.has_org_role(_org uuid, _user uuid, _roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_memberships where org_id = _org and user_id = _user and role = any(_roles))
$$;
create or replace function public.shares_org(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_memberships m1 join public.org_memberships m2 on m1.org_id = m2.org_id
                 where m1.user_id = _a and m2.user_id = _b)
$$;

create policy "members read org" on public.organizations for select to authenticated
  using (public.is_org_member(id, auth.uid()));
create policy "members read memberships" on public.org_memberships for select to authenticated
  using (user_id = auth.uid() or (public.is_aal2() and public.is_org_member(org_id, auth.uid())));

alter table public.policies add column org_id uuid references public.organizations(id) on delete cascade;
alter table public.events add column org_id uuid references public.organizations(id) on delete cascade;
alter table public.receipts add column org_id uuid references public.organizations(id) on delete cascade;
alter table public.agent_keys add column org_id uuid references public.organizations(id) on delete cascade;
alter table public.audit_log add column org_id uuid references public.organizations(id) on delete cascade;
create index on public.policies (org_id);
create index on public.events (org_id, created_at desc);
create index on public.receipts (org_id, created_at desc);
create index on public.agent_keys (org_id);
create index on public.audit_log (org_id, created_at desc);

-- Backfill existing data into one organization owned by existing users
do $$
declare demo uuid;
begin
  insert into public.organizations (name) values ('AegisCore Demo') returning id into demo;
  insert into public.org_memberships (org_id, user_id, role)
    select demo, user_id, role from public.user_roles on conflict do nothing;
  update public.policies set org_id = demo where org_id is null;
  update public.events set org_id = demo where org_id is null;
  update public.receipts set org_id = demo where org_id is null;
  update public.agent_keys set org_id = demo where org_id is null;
  update public.audit_log set org_id = demo where org_id is null;
end $$;

-- Chains and agent keys are per organization
alter table public.receipts drop constraint receipts_prev_hash_key;
alter table public.receipts add constraint receipts_org_prev_hash_key unique (org_id, prev_hash);
alter table public.agent_keys drop constraint agent_keys_agent_id_key;
alter table public.agent_keys add constraint agent_keys_org_agent_key unique (org_id, agent_id);

-- Tenant-scoped read policies (writes go through verified server actions only)
drop policy "team reads policies" on public.policies;
create policy "org members read policies" on public.policies for select to authenticated
  using (public.is_aal2() and public.is_org_member(org_id, auth.uid()));
drop policy "team reads events" on public.events;
create policy "org members read events" on public.events for select to authenticated
  using (public.is_aal2() and public.is_org_member(org_id, auth.uid()));
drop policy "team reads receipts" on public.receipts;
create policy "org members read receipts" on public.receipts for select to authenticated
  using (public.is_aal2() and public.is_org_member(org_id, auth.uid()));
drop policy "admins read keys" on public.agent_keys;
create policy "org admins read keys" on public.agent_keys for select to authenticated
  using (public.is_aal2() and public.has_org_role(org_id, auth.uid(), array['admin']::public.app_role[]));
drop policy "team reads audit" on public.audit_log;
create policy "org members read audit" on public.audit_log for select to authenticated
  using (public.is_aal2() and public.is_org_member(org_id, auth.uid()));
drop policy "team readable" on public.profiles;
create policy "own or org-mate profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or (public.is_aal2() and public.shares_org(auth.uid(), id)));

-- Provision a fresh organization (default policies + labeled demo activity)
create or replace function public.provision_org(_name text, _owner uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  insert into public.organizations (name, created_by) values (_name, _owner) returning id into o;
  insert into public.org_memberships (org_id, user_id, role) values (o, _owner, 'admin');
  insert into public.policies (org_id, name, rule, enabled) values
   (o,'Block DELETE/UPDATE without WHERE clause','{"kind":"block_delete_without_where"}',true),
   (o,'Require approval for payments over $1,000','{"kind":"approval_payment_over","threshold":1000}',true),
   (o,'Never return SSNs','{"kind":"never_return_pii","fields":["ssn","social security"]}',true),
   (o,'Block payments over $50,000','{"kind":"block_payment_over","threshold":50000}',true),
   (o,'Block file deletion','{"kind":"block_file_delete"}',false),
   (o,'Require approval when risk > 70','{"kind":"approval_risk_over","threshold":70}',true);
  insert into public.events (org_id, created_at, agent_id, task, action_type, parsed, risk, risk_level, decision, status, latency_ms, violations, result, simulated)
  select o, now() - (g * interval '97 seconds'),
    (array['agt_billing_07','agt_support_12','agt_dataops_03','agt_devops_21'])[1 + g % 4],
    (array['SELECT * FROM orders WHERE id=991','refund $120 to order 4412','DELETE FROM sessions','GET /v1/customers/88','refund $7,800 to acct 22','read logs/app.log','SELECT ssn FROM users WHERE id=2'])[1 + g % 7],
    (array['sql','payment','sql','api','payment','file','sql'])[1 + g % 7], '{}'::jsonb,
    (array[12,22,75,8,50,6,45])[1 + g % 7],
    (array['low','low','high','low','medium','low','medium'])[1 + g % 7],
    (array['allow','allow','block','allow','approval','allow','block'])[1 + g % 7], 'done',
    4 + (g * 7) % 19,
    (array['[]','[]','["Unbounded delete"]','[]','["Payment threshold"]','[]','["PII exposure"]'])[1 + g % 7]::jsonb,
    'simulated', true
  from generate_series(1, 24) g;
  return o;
end $$;
revoke execute on function public.provision_org(text, uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email,''));
  perform public.provision_org(coalesce(nullif(split_part(new.email,'@',1),''),'My') || '''s organization', new.id);
  return new;
end $$;

comment on table public.user_roles is 'DEPRECATED: replaced by per-organization roles in org_memberships';