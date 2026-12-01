-- For a new, isolated Supabase project. Review before using with an existing schema.
create table if not exists public.enquiries (
  id uuid primary key,
  reference text not null unique,
  status text not null default 'new',
  material text not null,
  start_mode text not null,
  need_type text not null,
  item_name text,
  description text not null,
  specifications jsonb not null default '{}'::jsonb,
  quantity bigint not null,
  quantity_unit text,
  customer_name text not null,
  company text,
  email text not null,
  phone text not null,
  location text not null,
  delivery_preference text,
  contact_method text,
  instructions text,
  files jsonb not null default '[]'::jsonb,
  uploads_completed boolean not null default false,
  upload_token_hash text,
  notification_status text not null default 'pending',
  idempotency_key_hash text,
  request_fingerprint text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists enquiries_idempotency_key_unique
  on public.enquiries (idempotency_key_hash) where idempotency_key_hash is not null;
create index if not exists enquiries_review_order
  on public.enquiries (created_at desc, id desc);

create table if not exists public.qutlas_staff_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin', 'catalogue_manager', 'pricing_manager', 'inventory_manager', 'order_manager', 'customer_support', 'production_manager', 'reporting')),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

alter table public.enquiries enable row level security;
alter table public.qutlas_staff_roles enable row level security;
revoke all on public.enquiries, public.qutlas_staff_roles from anon, authenticated;
grant all on public.enquiries, public.qutlas_staff_roles to service_role;

insert into storage.buckets (id, name, public, file_size_limit)
values ('qutlas-project-files', 'qutlas-project-files', false, 10485760)
on conflict (id) do nothing;
