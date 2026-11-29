-- Atomic WhatsApp OTP issue: the resend cooldown check and the insert run under a per-phone lock,
-- so a double tap or parallel requests cannot create (and send) several codes at once.
-- Returns the new row id, or raises 'otp_cooldown:<seconds left>'.
create or replace function claim_whatsapp_otp(
  p_phone text, p_purpose text, p_code_hash text, p_expires timestamptz, p_profile uuid, p_cooldown_sec int
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  last_at timestamptz;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('whatsapp_otp:' || p_phone));
  select created_at into last_at from whatsapp_otps
   where phone = p_phone and verified_at is null and delivery_status <> 'failed'
   order by created_at desc limit 1;
  if last_at is not null and last_at > now() - make_interval(secs => p_cooldown_sec) then
    raise exception 'otp_cooldown:%', ceil(p_cooldown_sec - extract(epoch from now() - last_at))::int;
  end if;
  insert into whatsapp_otps (phone, purpose, code_hash, expires_at, profile_id, delivery_status)
  values (p_phone, p_purpose, p_code_hash, p_expires, p_profile, 'sending')
  returning id into new_id;
  return new_id;
end $$;

revoke all on function claim_whatsapp_otp(text, text, text, timestamptz, uuid, int) from public, anon, authenticated;
grant execute on function claim_whatsapp_otp(text, text, text, timestamptz, uuid, int) to service_role;
