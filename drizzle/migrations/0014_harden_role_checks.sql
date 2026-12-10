DROP TRIGGER IF EXISTS on_auth_user_first_platform_admin ON auth.users;
REVOKE EXECUTE ON FUNCTION public.claim_first_platform_admin() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ select (auth.uid() is null or _user_id = auth.uid()) and exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

CREATE OR REPLACE FUNCTION public.has_any_role(_user_id uuid, _roles app_role[])
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ select (auth.uid() is null or _user_id = auth.uid()) and exists (select 1 from public.user_roles where user_id = _user_id and role = any(_roles)) $$;

CREATE OR REPLACE FUNCTION public.has_org_role(_org uuid, _user uuid, _roles app_role[])
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ select (auth.uid() is null or _user = auth.uid()) and exists (select 1 from public.org_memberships where org_id = _org and user_id = _user and role = any(_roles)) $$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_any_role(uuid, app_role[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_org_role(uuid, uuid, app_role[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_any_role(uuid, app_role[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, uuid, app_role[]) TO authenticated, service_role;