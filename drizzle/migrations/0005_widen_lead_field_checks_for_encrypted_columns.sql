alter table public.leads drop constraint leads_name_check;
alter table public.leads drop constraint leads_email_check;
alter table public.leads drop constraint leads_company_check;
alter table public.leads drop constraint leads_use_case_check;
alter table public.leads add constraint leads_name_check check (char_length(name) >= 1 and char_length(name) <= 400);
alter table public.leads add constraint leads_email_check check (char_length(email) >= 3 and char_length(email) <= 600);
alter table public.leads add constraint leads_company_check check (char_length(company) >= 1 and char_length(company) <= 400);
alter table public.leads add constraint leads_use_case_check check (char_length(use_case) >= 1 and char_length(use_case) <= 2000);