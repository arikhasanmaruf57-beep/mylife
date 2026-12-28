-- MyLife AI: skema PostgreSQL (Supabase atau Postgres 15+). Aman dijalankan berulang.
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  name text not null default '',
  timezone text not null default 'Asia/Jakarta',
  currency text not null default 'IDR',
  theme text not null default 'system' check (theme in ('light','dark','system')),
  whatsapp_number text unique,
  profile_done boolean not null default false,
  ai_access jsonb not null default '{"finance":true,"calendar":true,"tasks":true,"reminders":true,"notes":true,"goals":true}',
  notify jsonb not null default '{"browser":false,"whatsapp":false}',
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create table if not exists reset_tokens (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table if not exists rate_limits (
  key text primary key,
  hits int not null,
  reset_at timestamptz not null
);

create table if not exists wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  name text not null,
  kind text not null default 'cash' check (kind in ('cash','bank','ewallet','savings')),
  opening_balance numeric(18,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  name text not null,
  type text not null check (type in ('income','expense')),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, type, name)
);
create table if not exists debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  kind text not null check (kind in ('utang','piutang')),
  person text not null,
  amount numeric(18,2) not null check (amount > 0),
  due_date date,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table if not exists debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  debt_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  date date not null,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (debt_id, user_id) references debts (id, user_id) on delete cascade
);
create table if not exists recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  name text not null,
  type text not null default 'expense' check (type in ('income','expense')),
  amount numeric(18,2) not null check (amount > 0),
  wallet_id uuid not null,
  category_id uuid,
  repeat text not null check (repeat in ('daily','weekly','monthly','yearly')),
  anchor_date date not null,
  next_date date not null,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (wallet_id, user_id) references wallets (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references categories (id, user_id) on delete set null (category_id)
);
create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  type text not null check (type in ('income','expense','transfer')),
  amount numeric(18,2) not null check (amount > 0),
  wallet_id uuid not null,
  to_wallet_id uuid,
  category_id uuid,
  date date not null,
  note text not null default '',
  -- terisi bila transaksi berasal dari utang/piutang: memengaruhi saldo, bukan laporan pemasukan/pengeluaran
  debt_id uuid,
  debt_payment_id uuid,
  created_at timestamptz not null default now(),
  check ((type = 'transfer') = (to_wallet_id is not null)),
  check (to_wallet_id is null or to_wallet_id <> wallet_id),
  foreign key (wallet_id, user_id) references wallets (id, user_id) on delete restrict,
  foreign key (to_wallet_id, user_id) references wallets (id, user_id) on delete restrict,
  foreign key (category_id, user_id) references categories (id, user_id) on delete set null (category_id),
  foreign key (debt_id, user_id) references debts (id, user_id) on delete cascade,
  foreign key (debt_payment_id, user_id) references debt_payments (id, user_id) on delete cascade
);
create index if not exists tx_user_date on transactions (user_id, date desc);

create or replace view wallet_balances with (security_invoker = true) as
select w.id, w.user_id, w.name, w.kind, w.opening_balance, w.created_at,
  w.opening_balance
  + coalesce((select sum(case when t.type = 'income' then t.amount else -t.amount end)
              from transactions t where t.wallet_id = w.id), 0)
  + coalesce((select sum(t.amount) from transactions t where t.to_wallet_id = w.id), 0) as balance
from wallets w;

create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  category_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (user_id, category_id),
  foreign key (category_id, user_id) references categories (id, user_id) on delete cascade
);
create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  title text not null,
  period text not null default 'monthly' check (period in ('daily','weekly','monthly','long')),
  target_value numeric(18,2) not null check (target_value > 0),
  current_value numeric(18,2) not null default 0,
  unit text not null default '',
  wallet_id uuid,
  deadline date,
  achieved_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (wallet_id, user_id) references wallets (id, user_id) on delete set null (wallet_id)
);
create table if not exists habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create table if not exists habit_logs (
  habit_id uuid not null,
  user_id uuid not null,
  date date not null,
  primary key (habit_id, date),
  foreign key (habit_id, user_id) references habits (id, user_id) on delete cascade
);
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  repeat text not null default 'none' check (repeat in ('none','daily','weekly','monthly','yearly')),
  repeat_until date,
  category text not null default '',
  location text not null default '',
  note text not null default '',
  remind_minutes int check (remind_minutes >= 0),
  reminded_for timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  title text not null,
  remind_at timestamptz not null,
  repeat text not null default 'none' check (repeat in ('none','daily','weekly','monthly','yearly')),
  category text not null default '',
  status text not null default 'active' check (status in ('active','done')),
  snoozed_until timestamptz,
  notified_for timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists reminder_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  title text not null,
  action text not null,
  at timestamptz not null default now()
);
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'todo' check (status in ('todo','doing','done')),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  due_date date,
  category text not null default '',
  subtasks jsonb not null default '[]',
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  title text not null,
  content text not null default '',
  folder text not null default '',
  category text not null default '',
  tags text[] not null default '{}',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create table if not exists attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  note_id uuid not null,
  name text not null,
  mime text not null,
  size int not null check (size <= 2097152),
  data bytea not null,
  created_at timestamptz not null default now(),
  foreign key (note_id, user_id) references notes (id, user_id) on delete cascade
);
create table if not exists ai_messages (
  id bigserial primary key,
  user_id uuid not null references users on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  channel text not null default 'web',
  created_at timestamptz not null default now()
);
create table if not exists ai_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  tool text not null,
  args jsonb not null,
  summary text not null,
  channel text not null default 'web',
  status text not null default 'pending' check (status in ('pending','done','cancelled','failed')),
  created_at timestamptz not null default now()
);
create table if not exists ai_briefings (
  user_id uuid not null references users on delete cascade,
  kind text not null,
  date date not null,
  content text not null,
  primary key (user_id, kind, date)
);
create table if not exists wa_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  wa_id text unique,
  direction text not null check (direction in ('in','out')),
  body text not null,
  status text not null default '',
  error text not null default '',
  created_at timestamptz not null default now()
);

create or replace view debt_status with (security_invoker = true) as
select d.*, coalesce((select sum(p.amount) from debt_payments p where p.debt_id = d.id), 0) as paid from debts d;

-- Supabase membuka skema public lewat Data API. RLS tanpa policy menutupnya;
-- hanya server aplikasi (koneksi pemilik tabel) yang bisa membaca dan menulis.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
