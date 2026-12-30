create table if not exists preview_environment (
  singleton boolean primary key default true check(singleton),
  project_id text not null, mode text not null check(mode='preview'), created_at timestamptz not null default now()
);
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in('content','events','forms','products','booking-types','contacts','leads','deals')),
  slug text, revision uuid not null default gen_random_uuid(), data jsonb not null default '{}',
  state text not null default 'draft' check(state in('draft','published','scheduled','archived')),
  published_version uuid, pending_version uuid,publish_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(kind,slug)
);
create unique index if not exists contacts_email_unique on documents(lower(data->>'email')) where kind='contacts' and coalesce(data->>'email','')<>'';
create index if not exists documents_kind_recent on documents(kind,updated_at desc);
create table if not exists publication_versions (
  id uuid primary key default gen_random_uuid(), document_id uuid not null references documents(id) on delete restrict,
  source_revision uuid not null, snapshot jsonb not null, created_at timestamptz not null default now()
);
create table if not exists publication_reviews (
  id uuid primary key default gen_random_uuid(),document_id uuid not null references documents(id) on delete cascade,
  base_revision uuid not null, snapshot jsonb not null, actor text not null,
  expires_at timestamptz not null default now()+interval '15 minutes',used_at timestamptz,created_at timestamptz not null default now()
);
create index if not exists pub_reviews_exp on publication_reviews(document_id,expires_at);
create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),reference text not null unique,
  form_id uuid not null references documents(id),form_version uuid not null references publication_versions(id),
  contact_id uuid not null references documents(id),answers jsonb not null,created_at timestamptz not null default now()
);
create table if not exists registrations (
  id uuid primary key default gen_random_uuid(),reference text not null unique,
  event_id uuid not null references documents(id),event_version uuid not null references publication_versions(id),
  occurrence_id uuid not null,contact_id uuid not null references documents(id),answers jsonb not null default '{}',status text not null default 'registered' check(status in('registered','cancelled','attended','no_show')),
  revision uuid not null default gen_random_uuid(),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
  unique(event_id,occurrence_id,contact_id)
);
create index if not exists registrations_capacity on registrations(event_id,occurrence_id,status);
create table if not exists consent_events (
  id uuid primary key default gen_random_uuid(),contact_id uuid not null references documents(id),purpose text not null,
  granted boolean not null,evidence text not null,source_kind text not null,source_id uuid not null,created_at timestamptz not null default now(),
  unique(source_kind,source_id,purpose)
);
create table if not exists calendar_lock (singleton boolean primary key default true check(singleton));
insert into calendar_lock(singleton) values(true) on conflict do nothing;
create table if not exists bookings (
 id uuid primary key default gen_random_uuid(),reference text not null unique,
 booking_type_id uuid not null references documents(id),booking_type_version uuid not null references publication_versions(id),
 contact_id uuid not null references documents(id),start_at timestamptz not null,end_at timestamptz not null check(end_at>start_at),timezone text not null,
 note text not null default '',status text not null default 'requested' check(status in('requested','confirmed','cancelled','expired')),
 hold_until timestamptz,revision uuid not null default gen_random_uuid(),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index if not exists bookings_calendar on bookings(start_at,end_at,status);
create table if not exists orders (
 id uuid primary key default gen_random_uuid(),reference text not null unique,
 product_id uuid not null references documents(id),product_version uuid not null references publication_versions(id),
 contact_id uuid not null references documents(id),quantity integer not null check(quantity>0 and quantity<=50),
 amount_minor bigint not null check(amount_minor>=0),currency text not null check(currency='NGN'),
 status text not null default 'pending_test' check(status in('pending_test','paid_test','cancelled','refunded_test')),
 provider_ref text unique,revision uuid not null default gen_random_uuid(),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table if not exists payment_events (
 event_id text primary key,order_id uuid not null references orders(id),provider text not null check(provider='paystack_test_simulator'),
 reference text not null,amount_minor bigint not null,currency text not null,status text not null,
 created_at timestamptz not null default now()
);
create table if not exists intake_requests (
 kind text not null,resource_id uuid not null,idempotency_key text not null,request_hash text not null,response jsonb,
 created_at timestamptz not null default now(),primary key(kind,resource_id,idempotency_key)
);
create table if not exists import_batches (
 id uuid primary key default gen_random_uuid(),source text not null,actor text not null,
 review_token uuid not null default gen_random_uuid(),rows jsonb not null,counts jsonb not null,issues jsonb not null,expires_at timestamptz not null default now()+interval '1 day',
 committed_at timestamptz,created_at timestamptz not null default now()
);
create table if not exists source_ids (
 source text not null,kind text not null,legacy_id text not null,record_id uuid not null,content_hash text not null,
 batch_id uuid not null references import_batches(id),created_at timestamptz not null default now(),
 primary key(source,kind,legacy_id)
);
create table if not exists audit_log (
 id uuid primary key default gen_random_uuid(),actor text not null,action text not null,kind text not null,ref_id uuid,detail jsonb not null default '{}',created_at timestamptz not null default now()
);
create index if not exists audit_recent on audit_log(created_at desc);
create table if not exists rate_limits (
 key_hash text not null,bucket timestamptz not null,count integer not null,primary key(key_hash,bucket)
);
