-- Field agents cannot sign in until an admin enables the account.
update public.ec_profiles
set is_active = false,
    updated_at = now()
where role in ('polling_agent', 'backup_agent')
  and is_active = true;
