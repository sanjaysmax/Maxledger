-- Lets the welcome-email Edge Function read its Resend settings from Supabase
-- Vault, so they do not have to be typed into the dashboard Secrets page.
--
-- Vault names used: resend_api_key, resend_from, resend_reply_to (optional).
-- Only the service role can call this. The app (anon / authenticated) cannot.

create or replace function public.welcome_email_config()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets
  where name in ('resend_api_key', 'resend_from', 'resend_reply_to');
$$;

revoke all on function public.welcome_email_config() from public, anon, authenticated;
grant execute on function public.welcome_email_config() to service_role;
