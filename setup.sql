-- Run this in Supabase SQL Editor

create table if not exists customers (
  id text primary key,
  name text not null,
  phone text default '',
  note text default '',
  created_at text default ''
);

create table if not exists loans (
  id text primary key,
  customer_id text references customers(id) on delete cascade,
  principal numeric not null,
  interest_label text default '',
  interest_amount numeric default 0,
  repayment_type text default 'lump',
  issued_date text default '',
  due_date text default '',
  note text default ''
);

create table if not exists payments (
  id text primary key,
  loan_id text references loans(id) on delete cascade,
  amount numeric not null,
  date text default '',
  note text default ''
);

create table if not exists profile (
  id integer primary key default 1,
  name text default '',
  phone text default ''
);

-- Allow public access (shared PIN login handled in app)
alter table customers enable row level security;
alter table loans enable row level security;
alter table payments enable row level security;
alter table profile enable row level security;

create policy "public_all" on customers for all using (true) with check (true);
create policy "public_all" on loans for all using (true) with check (true);
create policy "public_all" on payments for all using (true) with check (true);
create policy "public_all" on profile for all using (true) with check (true);
