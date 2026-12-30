create table if not exists intake_file_quota (singleton boolean primary key default true check(singleton));
insert into intake_file_quota(singleton) values(true) on conflict do nothing;
create table if not exists intake_files (
 id uuid primary key default gen_random_uuid(),
 token_hash text not null unique,
 form_id uuid not null references documents(id),
 form_version uuid not null references publication_versions(id),
 request_key text not null,
 field_id text not null,
 name text not null,
 size_bytes integer not null check(size_bytes>0 and size_bytes<=10485760),
 expires_at timestamptz not null default now()+interval '20 minutes',
 submission_id uuid unique references submissions(id),
 sha256 text,
 created_at timestamptz not null default now(),
 unique(form_version,request_key)
);
create table if not exists intake_file_chunks (
 file_id uuid not null references intake_files(id) on delete cascade,
 chunk_index integer not null check(chunk_index>=0 and chunk_index<10),
 bytes bytea not null check(octet_length(bytes)>0 and octet_length(bytes)<=1048576),
 primary key(file_id,chunk_index)
);
alter table submissions add column if not exists lead_id uuid references documents(id);
alter table submissions add column if not exists source text not null default 'Website form';
alter table submissions add column if not exists reviewed_at timestamptz;
