-- Isolated development only. No publication or binding quote issuance is enabled.
create table if not exists public.qutlas_quote_drafts (
  id uuid primary key default gen_random_uuid(),
  template jsonb not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.qutlas_quote_drafts enable row level security;
revoke all on public.qutlas_quote_drafts from anon, authenticated;
grant select, insert on public.qutlas_quote_drafts to service_role;
