alter table public.android_notification_devices add column fcm_token text check(fcm_token is null or (octet_length(fcm_token) between 20 and 1024));
create unique index android_notification_devices_fcm_token_unique on public.android_notification_devices(fcm_token) where fcm_token is not null;
create index android_notification_devices_fcm_recipient on public.android_notification_devices(user_id,couple_id,expires_at) where fcm_token is not null;
revoke all on public.android_notification_devices from anon, authenticated;
grant select,insert,update,delete on public.android_notification_devices to service_role;
