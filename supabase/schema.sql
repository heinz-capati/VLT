-- VLT Phase 2 Schema (Feature #1: Accounts & Net Worth Snapshots)
-- Run in Supabase SQL Editor.

create extension if not exists "pgcrypto";

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  institution text not null,
  tier text not null check (tier in ('spendable', 'reserve', 'at_work', 'liability')),
  currency text not null default 'PHP',
  fx_rate numeric(14, 6) not null default 1 check (fx_rate > 0),
  balance numeric(18, 4) not null default 0,
  statement_type text check (statement_type in ('single', 'installment')),
  credit_limit numeric(18, 4) check (credit_limit is null or credit_limit >= 0),
  vault_holdings jsonb,
  due_date date,
  archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accounts_user_id_idx on public.accounts (user_id);
create index if not exists accounts_user_archived_idx on public.accounts (user_id, archived);

create table if not exists public.net_worth_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  snapshot_date date not null,
  net_worth numeric(18, 4) not null default 0,
  liquidity numeric(18, 4) not null default 0,
  reserve numeric(18, 4) not null default 0,
  at_work numeric(18, 4) not null default 0,
  liabilities numeric(18, 4) not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, snapshot_date)
);

create index if not exists net_worth_snapshots_user_date_idx
  on public.net_worth_snapshots (user_id, snapshot_date);

alter table public.accounts enable row level security;
alter table public.net_worth_snapshots enable row level security;

create policy "accounts_select_own"
  on public.accounts for select
  using (auth.uid() = user_id);

create policy "accounts_insert_own"
  on public.accounts for insert
  with check (auth.uid() = user_id);

create policy "accounts_update_own"
  on public.accounts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "accounts_delete_own"
  on public.accounts for delete
  using (auth.uid() = user_id);

create policy "snapshots_select_own"
  on public.net_worth_snapshots for select
  using (auth.uid() = user_id);

create policy "snapshots_insert_own"
  on public.net_worth_snapshots for insert
  with check (auth.uid() = user_id);

create policy "snapshots_update_own"
  on public.net_worth_snapshots for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "snapshots_delete_own"
  on public.net_worth_snapshots for delete
  using (auth.uid() = user_id);

-- VLT Phase 3 Schema (Feature #2: Transactions & Recurring Rules)

create table if not exists public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  amount numeric(18, 4) not null default 0 check (amount >= 0),
  account_id uuid references public.accounts (id) on delete set null,
  category text not null default 'Fixed / Subs',
  due_day integer not null default 1 check (due_day between 1 and 31),
  last_paid_month text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists recurring_rules_user_id_idx on public.recurring_rules (user_id);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('out', 'in', 'move', 'sync')),
  amount numeric(18, 4) not null default 0,
  fee numeric(18, 4) not null default 0,
  adjustment numeric(18, 4) not null default 0,
  currency text not null default 'PHP',
  fx_rate numeric(14, 6) not null default 1 check (fx_rate > 0),
  php_amount numeric(18, 4) not null default 0,
  from_account_id uuid references public.accounts (id) on delete set null,
  to_account_id uuid references public.accounts (id) on delete set null,
  category text,
  is_event boolean not null default false,
  merchant text,
  tx_date date not null default current_date,
  recurring_rule_id uuid references public.recurring_rules (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, tx_date desc, created_at desc);

alter table public.recurring_rules enable row level security;
alter table public.transactions enable row level security;

create policy "recurring_rules_select_own"
  on public.recurring_rules for select
  using (auth.uid() = user_id);

create policy "recurring_rules_insert_own"
  on public.recurring_rules for insert
  with check (auth.uid() = user_id);

create policy "recurring_rules_update_own"
  on public.recurring_rules for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "recurring_rules_delete_own"
  on public.recurring_rules for delete
  using (auth.uid() = user_id);

create policy "transactions_select_own"
  on public.transactions for select
  using (auth.uid() = user_id);

create policy "transactions_insert_own"
  on public.transactions for insert
  with check (auth.uid() = user_id);

create policy "transactions_update_own"
  on public.transactions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "transactions_delete_own"
  on public.transactions for delete
  using (auth.uid() = user_id);

-- Idempotent migration for existing databases
alter table public.accounts
  add column if not exists credit_limit numeric(18, 4);

alter table public.accounts
  add column if not exists vault_holdings jsonb;

-- VLT Phase 4 Schema (Feature #3: Monthly Budgets)

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  month text not null,
  category text not null,
  monthly_cap numeric(18, 4) not null default 0 check (monthly_cap >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, month, category)
);

create index if not exists budgets_user_month_idx on public.budgets (user_id, month);

alter table public.budgets enable row level security;

create policy "budgets_select_own"
  on public.budgets for select
  using (auth.uid() = user_id);

create policy "budgets_insert_own"
  on public.budgets for insert
  with check (auth.uid() = user_id);

create policy "budgets_update_own"
  on public.budgets for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "budgets_delete_own"
  on public.budgets for delete
  using (auth.uid() = user_id);
