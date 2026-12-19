-- First-class Backup Agent role (enum value only — must commit before use).
alter type public.ec_app_role add value if not exists 'backup_agent';
