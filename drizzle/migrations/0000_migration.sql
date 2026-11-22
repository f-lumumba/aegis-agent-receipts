create type public.app_role as enum ('admin','engineer','viewer');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

-- true when the caller's session passed two-step verification
create or replace function public.is_aal2()
returns boolean language sql stable as $$
  select coalesce(auth.jwt()->>'aal','') = 'aal2'
$$;

create or replace function public.has_any_role(_user_id uuid, _roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = any(_roles))
$$;

create policy "own roles readable" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or (public.is_aal2() and public.has_role(auth.uid(),'admin')));

-- Team directory (email only) for admin role management
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "team readable" on public.profiles for select to authenticated using (public.is_aal2());

-- first user = admin, everyone after = viewer
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email,''));
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  else
    insert into public.user_roles (user_id, role) values (new.id, 'viewer');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.policies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 300),
  rule jsonb not null,
  enabled boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now()
);
grant select on public.policies to authenticated;
grant all on public.policies to service_role;
alter table public.policies enable row level security;
create policy "team reads policies" on public.policies for select to authenticated using (public.is_aal2());

insert into public.policies (name, rule, enabled) values
 ('Block DELETE/UPDATE without WHERE clause','{"kind":"block_delete_without_where"}',true),
 ('Require approval for payments over $1,000','{"kind":"approval_payment_over","threshold":1000}',true),
 ('Never return SSNs','{"kind":"never_return_pii","fields":["ssn","social security"]}',true),
 ('Block payments over $50,000','{"kind":"block_payment_over","threshold":50000}',true),
 ('Block file deletion','{"kind":"block_file_delete"}',false),
 ('Require approval when risk > 70','{"kind":"approval_risk_over","threshold":70}',true);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid,
  agent_id text not null,
  task text not null,
  action_type text not null,
  parsed jsonb not null,
  risk integer not null,
  risk_level text not null,
  reasons jsonb not null default '[]',
  checks jsonb not null default '[]',
  decision text not null,
  status text not null,
  latency_ms double precision not null,
  violations jsonb not null default '[]',
  result text,
  simulated boolean not null default false,
  decided_by uuid
);
create index on public.events (created_at desc);
create index on public.events (user_id, created_at desc);
grant select on public.events to authenticated;
grant all on public.events to service_role;
alter table public.events enable row level security;
create policy "team reads events" on public.events for select to authenticated using (public.is_aal2());

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  event_id uuid,
  hash text not null unique,
  prev_hash text not null unique,
  body jsonb not null,
  signature text not null,
  public_key text not null
);
grant select on public.receipts to authenticated;
grant all on public.receipts to service_role;
alter table public.receipts enable row level security;
create policy "team reads receipts" on public.receipts for select to authenticated using (public.is_aal2());

create table public.agent_keys (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null unique,
  key_prefix text not null,
  key_hash text not null,
  rotated_at timestamptz not null default now(),
  rotated_by uuid
);
grant select on public.agent_keys to authenticated;
grant all on public.agent_keys to service_role;
alter table public.agent_keys enable row level security;
create policy "admins read keys" on public.agent_keys for select to authenticated
  using (public.is_aal2() and public.has_role(auth.uid(),'admin'));

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null,
  detail text not null
);
grant select on public.audit_log to authenticated;
grant all on public.audit_log to service_role;
alter table public.audit_log enable row level security;
create policy "team reads audit" on public.audit_log for select to authenticated using (public.is_aal2());

-- Simulated demo activity, clearly flagged
insert into public.events (created_at, agent_id, task, action_type, parsed, risk, risk_level, decision, status, latency_ms, violations, result, simulated)
select now() - (g * interval '97 seconds'),
  (array['agt_billing_07','agt_support_12','agt_dataops_03','agt_devops_21'])[1 + g % 4],
  (array['SELECT * FROM orders WHERE id=991','refund $120 to order 4412','DELETE FROM sessions','GET /v1/customers/88','refund $7,800 to acct 22','read logs/app.log','SELECT ssn FROM users WHERE id=2'])[1 + g % 7],
  (array['sql','payment','sql','api','payment','file','sql'])[1 + g % 7],
  '{}'::jsonb,
  (array[12,22,75,8,50,6,45])[1 + g % 7],
  (array['low','low','high','low','medium','low','medium'])[1 + g % 7],
  (array['allow','allow','block','allow','approval','allow','block'])[1 + g % 7],
  'done',
  4 + (g * 7) % 19,
  (array['[]','[]','["Unbounded delete"]','[]','["Payment threshold"]','[]','["PII exposure"]'])[1 + g % 7]::jsonb,
  'simulated',
  true
from generate_series(1, 24) g;