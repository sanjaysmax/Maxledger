-- The welcome-email function writes this table as service_role.
-- Without this grant the function fails with "permission denied for table
-- welcome_emails" and no email is sent. The app's own roles still have no access.
grant select, insert, delete on table public.welcome_emails to service_role;
