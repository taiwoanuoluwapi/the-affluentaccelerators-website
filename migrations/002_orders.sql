alter table orders add column if not exists delivery jsonb not null default '{}'::jsonb;
alter table orders add column if not exists fulfilment jsonb not null default '{}'::jsonb;
create index if not exists lead_contact_idx on documents ((data->>'contact_id')) where kind='leads';
