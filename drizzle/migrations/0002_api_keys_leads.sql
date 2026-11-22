alter table public.agent_keys add column if not exists name text not null default 'default';
alter table public.agent_keys add column if not exists expires_at timestamptz;
alter table public.agent_keys add column if not exists revoked_at timestamptz;
alter table public.agent_keys add column if not exists last_used_at timestamptz;
create unique index if not exists agent_keys_key_hash_idx on public.agent_keys (key_hash);

alter table public.events add column if not exists source text not null default 'sandbox';
alter table public.events add column if not exists key_id uuid;
create index if not exists events_key_time_idx on public.events (key_id, created_at);

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
grant select on public.platform_admins to authenticated;
grant all on public.platform_admins to service_role;
alter table public.platform_admins enable row level security;
create policy "read own platform admin row" on public.platform_admins for select to authenticated using (user_id = auth.uid());

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;
grant execute on function public.is_platform_admin() to authenticated;

create or replace function public.claim_first_platform_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.platform_admins) then
    insert into public.platform_admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_first_platform_admin after insert on auth.users
  for each row execute function public.claim_first_platform_admin();

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  company text not null check (char_length(company) between 1 and 120),
  agents text not null check (char_length(agents) between 1 and 20),
  use_case text not null check (char_length(use_case) between 1 and 1000),
  ip_hash text not null
);
create index leads_ip_time_idx on public.leads (ip_hash, created_at);
grant select on public.leads to authenticated;
grant all on public.leads to service_role;
alter table public.leads enable row level security;
create policy "platform admins read leads" on public.leads for select to authenticated using (public.is_aal2() and public.is_platform_admin());