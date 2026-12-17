-- The welcome email now goes out through Gmail instead of Resend.
-- Vault names used: gmail_user, gmail_app_password.
-- Only the service role can call this. The app (anon / authenticated) cannot.

create or replace function public.welcome_email_config()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets
  where name in ('gmail_user', 'gmail_app_password');
$$;

revoke all on function public.welcome_email_config() from public, anon, authenticated;
grant execute on function public.welcome_email_config() to service_role;
