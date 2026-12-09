-- SUBSCOPE relational schema (PostgreSQL / Supabase, free-tier compatible).
-- Optional: the app runs fully local without this. It defines the cloud model the
-- local store mirrors, with row-level security so no user can read another's data.
-- Money is stored as integer minor units (bigint) plus an ISO 4217 currency code.

create extension if not exists pgcrypto;

-- ---------- Public reference data (no user data) ----------
create table public.subscription_categories (
  id text primary key,
  group_label text not null,
  label text not null,
  owner_id uuid references auth.users on delete cascade,      -- null = built-in, else custom
  created_at timestamptz not null default now()
);

create table public.data_sources (
  id text primary key,                                          -- 'user', 'announced', 'public', 'ecb'
  description text not null
);

create table public.providers (
  id text primary key,
  name text not null,
  website text not null check (website ~ '^https://'),
  category_id text not null references public.subscription_categories,
  supported_countries text[] not null default '{}',
  billing_options text[] not null default '{}',
  cancellation_url text,
  support_url text,
  logo_url text,                                                -- only officially licensed assets
  last_verified_at date,                                        -- null until independently verified
  created_at timestamptz not null default now()
);

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.providers on delete cascade,
  country text not null,
  name text not null,
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null,
  billing_unit text not null check (billing_unit in ('day','week','month','year')),
  billing_count int not null default 1 check (billing_count between 1 and 120),
  features jsonb not null default '[]',
  usage_limits text,
  source_id text not null references public.data_sources,
  source_url text,
  verified_at date not null,
  unique (provider_id, country, name, billing_unit, billing_count)
);

create table public.currency_exchange_rates (
  base char(3) not null,
  quote char(3) not null,
  rate numeric(20,10) not null check (rate > 0),
  rate_date date not null,
  source_id text not null references public.data_sources,
  fetched_at timestamptz not null default now(),
  primary key (base, quote, rate_date)
);

-- ---------- Private user data ----------
create table public.user_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  display_name text not null check (length(display_name) between 1 and 60),
  country text not null,
  currency char(3) not null,
  time_zone text not null,
  locale text not null default 'en-US',
  plan text not null default 'free' check (plan in ('free','pro','premium','family','business')),
  notification_prefs jsonb not null default '{}',
  goals text[] not null default '{}',
  consent jsonb not null default '{}',                          -- consent records with timestamps
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.household_groups on delete cascade,
  user_id uuid references auth.users on delete cascade,
  invited_email text,
  role text not null check (role in ('owner','admin','member','readonly')),
  status text not null default 'invited' check (status in ('invited','active','removed')),
  created_at timestamptz not null default now(),
  id uuid primary key default gen_random_uuid(),
  unique (household_id, user_id),
  check (user_id is not null or invited_email is not null)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  household_id uuid references public.household_groups on delete set null,
  provider_id text references public.providers,
  category_id text not null references public.subscription_categories,
  name text not null check (length(name) between 1 and 80),
  description text,
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null,
  frequency text not null check (frequency in ('weekly','monthly','quarterly','yearly','custom')),
  interval_unit text check (interval_unit in ('day','week','month','year')),
  interval_count int check (interval_count between 1 and 120),
  start_date date not null,
  end_date date,
  trial_end_date date,
  cancel_deadline date,
  payment_method_label text check (payment_method_label !~ '\d{13,19}'),  -- labels only, never PANs
  status text not null default 'active' check (status in ('active','trial','paused','cancelled','archived')),
  shared boolean not null default false,
  private boolean not null default false,
  alt_plan jsonb,
  usage jsonb not null default '{}',
  cancellation_notes text,
  notes text check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (frequency <> 'custom' or (interval_unit is not null and interval_count is not null)),
  check (end_date is null or end_date >= start_date)
);
create index on public.subscriptions (user_id, status);
create index on public.subscriptions (household_id) where household_id is not null;

create table public.payment_schedules (                      -- pause windows; schedule derived from start_date + interval
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions on delete cascade,
  paused_from date not null,
  paused_to date,
  check (paused_to is null or paused_to >= paused_from)
);

create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions on delete cascade,
  due_date date not null,
  status text not null check (status in ('paid','failed','overdue','refunded')),
  amount_minor bigint,
  currency char(3),
  fx_rate numeric(20,10),
  fx_rate_date date,
  recorded_at timestamptz not null default now(),
  unique (subscription_id, due_date)
);
create index on public.payment_records (subscription_id, due_date);

create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions on delete cascade,
  effective_date date not null,
  old_amount_minor bigint not null,
  new_amount_minor bigint not null,
  currency char(3) not null,
  frequency text not null,
  source_id text not null references public.data_sources,
  note text,
  recorded_at timestamptz not null default now()
);
create index on public.price_history (subscription_id, effective_date);

create table public.usage_records (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions on delete cascade,
  recorded_on date not null,
  last_used date,
  uses_per_month numeric check (uses_per_month >= 0),
  hours_per_month numeric check (hours_per_month between 0 and 744),
  usefulness smallint check (usefulness between 1 and 5),
  importance smallint check (importance between 1 and 5),
  source text not null default 'user'
);

create table public.transaction_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  file_name text not null,
  row_count int not null,
  valid_count int not null,
  errors jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table public.detected_recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.transaction_imports on delete cascade,
  merchant_key text not null,
  label text not null,
  frequency text not null,
  occurrences int not null,
  latest_amount_minor bigint not null,
  currency char(3) not null,
  confidence numeric(4,3) not null check (confidence between 0 and 1),
  matched_subscription_id uuid references public.subscriptions on delete set null,
  kind text not null check (kind in ('new','existing','amount-changed')),
  resolution text check (resolution in ('created','confirmed','price-updated','ignored')),
  transactions jsonb not null default '[]'
);

create table public.potential_duplicates (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('duplicate','overlap')),
  subscription_ids uuid[] not null,
  confidence numeric(4,3) not null,
  reasons text[] not null,
  dismissed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.savings_recommendations (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null,
  subscription_ids uuid[] not null,
  monthly_minor bigint,
  currency char(3) not null,
  basis text not null,
  dismissed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.cancellation_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  subscription_id uuid references public.subscriptions on delete set null,
  subscription_name text not null,
  kind text not null check (kind in ('cancel','downgrade')),
  effective_date date not null,
  reason text,
  monthly_saved_minor bigint not null,
  replacement_monthly_minor bigint not null default 0,
  currency char(3) not null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  dedupe_key text not null,
  kind text not null,
  title text not null,
  body text not null,
  channel text not null check (channel in ('in_app','email','push')),
  scheduled_for timestamptz not null,
  sent_at timestamptz,
  read_at timestamptz,
  unique (user_id, dedupe_key, channel)
);

create table public.financial_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  report_type text not null,
  period_from date not null,
  period_to date not null,
  currency char(3) not null,
  filters jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  messages jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table public.external_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  provider text not null,                                       -- regulated aggregator only
  status text not null check (status in ('pending','active','revoked','error')),
  consent_expires_at timestamptz,
  vault_secret_id uuid,                                          -- token lives in Supabase Vault, never in this table
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigserial primary key,
  user_id uuid references auth.users on delete set null,
  action text not null,
  entity text,
  entity_id text,
  detail jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (user_id, created_at desc);

-- ---------- Row-level security ----------
alter table public.user_profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payment_schedules enable row level security;
alter table public.payment_records enable row level security;
alter table public.price_history enable row level security;
alter table public.usage_records enable row level security;
alter table public.transaction_imports enable row level security;
alter table public.detected_recurring_transactions enable row level security;
alter table public.potential_duplicates enable row level security;
alter table public.savings_recommendations enable row level security;
alter table public.cancellation_records enable row level security;
alter table public.household_groups enable row level security;
alter table public.household_members enable row level security;
alter table public.notifications enable row level security;
alter table public.financial_reports enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.external_integrations enable row level security;
alter table public.audit_logs enable row level security;
alter table public.subscription_categories enable row level security;
alter table public.providers enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.currency_exchange_rates enable row level security;
alter table public.data_sources enable row level security;

-- Public reference data: readable by signed-in users, writable only by service role.
create policy ref_read on public.providers for select to authenticated using (true);
create policy ref_read on public.subscription_plans for select to authenticated using (true);
create policy ref_read on public.currency_exchange_rates for select to authenticated using (true);
create policy ref_read on public.data_sources for select to authenticated using (true);
create policy cat_read on public.subscription_categories for select to authenticated using (owner_id is null or owner_id = auth.uid());
create policy cat_write on public.subscription_categories for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Household role helper.
create or replace function public.household_role(h uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from household_members where household_id = h and user_id = auth.uid() and status = 'active'
$$;

create policy own_profile on public.user_profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Subscriptions: owner has full access; household members see shared, non-private rows per role.
create policy sub_owner on public.subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy sub_household_read on public.subscriptions for select to authenticated using (
  household_id is not null and not private and (
    public.household_role(household_id) in ('owner','admin')
    or (shared and public.household_role(household_id) in ('member','readonly'))
  )
);
create policy sub_household_edit on public.subscriptions for update to authenticated using (
  household_id is not null and shared and not private and public.household_role(household_id) in ('owner','admin')
) with check (household_id is not null);

-- Child tables inherit access from their subscription.
create or replace function public.can_see_subscription(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from subscriptions s where s.id = sid and (
    s.user_id = auth.uid() or (s.household_id is not null and not s.private and (
      household_role(s.household_id) in ('owner','admin') or (s.shared and household_role(s.household_id) in ('member','readonly'))))))
$$;
create or replace function public.owns_subscription(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from subscriptions s where s.id = sid and s.user_id = auth.uid())
$$;

create policy child_read on public.payment_schedules for select to authenticated using (public.can_see_subscription(subscription_id));
create policy child_write on public.payment_schedules for all to authenticated using (public.owns_subscription(subscription_id)) with check (public.owns_subscription(subscription_id));
create policy child_read on public.payment_records for select to authenticated using (public.can_see_subscription(subscription_id));
create policy child_write on public.payment_records for all to authenticated using (public.owns_subscription(subscription_id)) with check (public.owns_subscription(subscription_id));
create policy child_read on public.price_history for select to authenticated using (public.can_see_subscription(subscription_id));
create policy child_write on public.price_history for all to authenticated using (public.owns_subscription(subscription_id)) with check (public.owns_subscription(subscription_id));
create policy own_usage on public.usage_records for all to authenticated using (public.owns_subscription(subscription_id)) with check (public.owns_subscription(subscription_id));

create policy own_rows on public.transaction_imports for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rows on public.detected_recurring_transactions for all to authenticated
  using (exists (select 1 from transaction_imports i where i.id = import_id and i.user_id = auth.uid()))
  with check (exists (select 1 from transaction_imports i where i.id = import_id and i.user_id = auth.uid()));
create policy own_rows on public.potential_duplicates for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rows on public.savings_recommendations for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rows on public.cancellation_records for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rows on public.notifications for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rows on public.financial_reports for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rows on public.ai_conversations for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_rows on public.external_integrations for select to authenticated using (user_id = auth.uid());
create policy own_audit on public.audit_logs for select to authenticated using (user_id = auth.uid());  -- insert via service role only

create policy hh_read on public.household_groups for select to authenticated using (owner_id = auth.uid() or public.household_role(id) is not null);
create policy hh_owner on public.household_groups for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy hm_read on public.household_members for select to authenticated using (public.household_role(household_id) is not null);
create policy hm_manage on public.household_members for all to authenticated using (public.household_role(household_id) in ('owner','admin')) with check (public.household_role(household_id) in ('owner','admin'));

insert into public.data_sources (id, description) values
  ('user', 'Reported by the user'),
  ('announced', 'Officially announced by the provider'),
  ('public', 'Observed on the provider''s public pricing page'),
  ('ecb', 'European Central Bank reference rates');
