create table public.android_notification_devices (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  couple_id uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '90 days')
);
alter table public.android_notification_devices enable row level security;
revoke all on public.android_notification_devices from anon, authenticated, public;
grant select,insert,update,delete on public.android_notification_devices to service_role;
create index android_notification_devices_user_idx on public.android_notification_devices(user_id);
create index android_notification_devices_expiry_idx on public.android_notification_devices(expires_at);
