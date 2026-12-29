-- One-time bridging setup for the existing send-only Google service account.
-- Vault is not exposed to client roles; only the trusted Edge service can use these RPCs.
create table ask_kokusu_private.fcm_setup_grant (
  id boolean primary key default true check(id),
  code_hash text not null check(code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  key_id text
);
alter table ask_kokusu_private.fcm_setup_grant enable row level security;
revoke all on ask_kokusu_private.fcm_setup_grant from public,anon,authenticated;
grant usage on schema ask_kokusu_private to service_role;
grant select,update on ask_kokusu_private.fcm_setup_grant to service_role;

create function public.ask_fcm_config()
returns jsonb language sql stable security invoker set search_path='' as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets
    where name='ask_kokusu_fcm_config_v1' limit 1
$$;
create function public.ask_fcm_setup_state(p_hash text)
returns text language sql stable security invoker set search_path='' as $$
  select coalesce((select case when used_at is not null then 'completed'
                      when expires_at<=now() then 'expired'
                      else 'ready' end
    from ask_kokusu_private.fcm_setup_grant where code_hash=p_hash),'invalid')
$$;
create function public.ask_fcm_setup_save(p_hash text,p_config jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare g ask_kokusu_private.fcm_setup_grant%rowtype;
begin
  select * into g from ask_kokusu_private.fcm_setup_grant where code_hash=p_hash for update;
  if not found or g.used_at is not null or g.expires_at<=now() then return false; end if;
  if p_config->'service'->>'project_id' is distinct from 'ask-kokusu-ibosu-2026'
    or p_config->'service'->>'client_email' is distinct from 'ask-kokusu-notifier@ask-kokusu-ibosu-2026.iam.gserviceaccount.com'
    or coalesce(p_config->'service'->>'private_key_id','') !~ '^[a-f0-9]{40}$'
    or coalesce(p_config->>'api_key','') !~ '^AIza[A-Za-z0-9_-]{30,60}$'
    then return false; end if;
  if exists(select 1 from vault.secrets where name='ask_kokusu_fcm_config_v1') then return false; end if;
  perform vault.create_secret(p_config::text,'ask_kokusu_fcm_config_v1','Aşk Kokusu restricted FCM sender and Android public SDK configuration');
  update ask_kokusu_private.fcm_setup_grant set used_at=now(),key_id=p_config->'service'->>'private_key_id' where id=g.id;
  return true;
end
$$;
revoke all on function public.ask_fcm_config(),public.ask_fcm_setup_state(text),public.ask_fcm_setup_save(text,jsonb) from public,anon,authenticated;
grant execute on function public.ask_fcm_config(),public.ask_fcm_setup_state(text),public.ask_fcm_setup_save(text,jsonb) to service_role;
