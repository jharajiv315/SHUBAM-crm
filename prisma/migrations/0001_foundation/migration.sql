create table if not exists companies(id text primary key, settings jsonb not null);
create table if not exists users(id text primary key, company text not null references companies, email text unique not null, name text not null, role text not null, hash text not null, active boolean default true);
create table if not exists sessions(token text primary key, uid text not null references users, expires timestamptz not null);
create table if not exists customers(id text primary key, company text not null references companies, owner text references users, phone text not null, data jsonb not null, created timestamptz not null default now(), archived boolean default false, unique(company,phone));
create index if not exists customer_owner on customers(company,owner);
create table if not exists records(id text primary key, company text not null references companies, kind text not null, customer text references customers, author text references users, data jsonb not null, created timestamptz not null default now());
create index if not exists record_lookup on records(company,kind,customer);
