-- WhatsApp codes for password reset. Each code is single-use and only valid for the purpose it was sent for.
alter table whatsapp_otps drop constraint if exists whatsapp_otps_purpose_check;
alter table whatsapp_otps add constraint whatsapp_otps_purpose_check
  check (purpose in ('login', 'register', 'verify_phone', 'team_owner', 'reset_password'));

-- One mobile number = one account (profiles.phone is already unique; make the intent explicit and case-proof)
create unique index if not exists profiles_phone_uq on profiles (phone) where phone is not null;
