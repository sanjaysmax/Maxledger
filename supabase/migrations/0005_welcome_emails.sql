-- Welcome email: remembers who has already been sent one, so a person gets it
-- exactly once, even if they sign in on several phones.
--
-- Only the welcome-email Edge Function writes here (with the service role).
-- Row level security is on and there are no policies, so the app itself
-- (anon / authenticated keys) cannot read or write this table.

create table if not exists public.welcome_emails (
  user_id uuid primary key references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now()
);

alter table public.welcome_emails enable row level security;

revoke all on table public.welcome_emails from public, anon, authenticated;
