-- Additive, no backfill: current clients, filters, billing and auth are unchanged.
alter table public.companies add column if not exists creative_profile jsonb
  check (creative_profile is null or (jsonb_typeof(creative_profile)='object' and octet_length(creative_profile::text)<=6000));
alter table public.filters add column if not exists creative_master_id uuid;
alter table public.filters add column if not exists creative_design jsonb
  check (creative_design is null or (jsonb_typeof(creative_design)='object' and octet_length(creative_design::text)<=500000));
create unique index if not exists creative_copy_per_company on public.filters(company_id,creative_master_id) where creative_master_id is not null;
-- No FK to master: deleting a master must never delete or modify a customer's copy.
create table if not exists public.creative_masters (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category text not null check (char_length(btrim(category)) between 1 and 100),
  published boolean not null default false,
  design jsonb not null check (jsonb_typeof(design)='object' and octet_length(design::text)<=500000 and design->>'version'='1' and design->>'height' in ('1350','1920') and jsonb_typeof(design->'layers')='array'),
  created_at timestamptz not null default now()
);
create table if not exists public.creative_onboarding (
  company_id uuid primary key references public.companies(id) on delete cascade,
  masters jsonb not null check (jsonb_typeof(masters)='array' and octet_length(masters::text)<=10000000),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.creative_masters enable row level security;
alter table public.creative_onboarding enable row level security;
revoke all on public.creative_masters,public.creative_onboarding from public,anon;
grant select,insert,update,delete on public.creative_masters to authenticated;
grant select,insert,update on public.creative_onboarding to authenticated;
grant select,insert,update,delete on public.creative_masters,public.creative_onboarding to service_role;
create policy "creative master admin only" on public.creative_masters for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "creative onboarding admin only" on public.creative_onboarding for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
