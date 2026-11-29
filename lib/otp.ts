// Self-contained WhatsApp OTP issuance, verification, and Supabase Auth session minting.
// Works directly with Meta's WhatsApp Cloud API (Permanent Access Token + Phone Number ID)
// without requiring third-party SMS providers or manual Supabase hook setup.
import { randomInt } from "node:crypto";
import { db, dbConfigured, HttpError, userClient } from "./supabase";
import { envWhatsAppConfig, hashOtp, sendWhatsAppOtp, verifyOtpHash, type WhatsAppConfig } from "./whatsapp";

let cache: { at: number; val: WhatsAppConfig } | null = null;
export function clearWhatsAppConfigCache() { cache = null; }

export async function getWhatsAppConfig(skipCache = false): Promise<WhatsAppConfig> {
  if (!skipCache && cache && Date.now() - cache.at < 15_000) return cache.val;
  let dbCfg: Record<string, string> = {};
  if (dbConfigured()) {
    try {
      const { data } = await db().from("integration_settings").select("value").eq("key", "whatsapp").maybeSingle();
      if (data?.value && typeof data.value === "object") dbCfg = data.value as Record<string, string>;
    } catch {}
  }
  const base = envWhatsAppConfig();
  const pick = (k: string, fallback: string) => (dbCfg[k] && String(dbCfg[k]).trim()) || fallback;
  const token = pick("token", base.token);
  const phoneNumberId = pick("phoneNumberId", base.phoneNumberId);
  const wabaId = pick("wabaId", base.wabaId);
  const template = pick("template", base.template) || "flexon_login_code";
  const lang = pick("lang", base.lang) || "en";
  const mode = (pick("mode", base.mode) === "text" ? "text" : "template") as "template" | "text";
  const appSecret = pick("appSecret", base.appSecret);
  const verifyToken = pick("verifyToken", base.verifyToken);
  const hasDb = Boolean(dbCfg.token || dbCfg.phoneNumberId || dbCfg.wabaId);
  const hasEnv = base.source !== "none";
  const source = hasDb && hasEnv ? "mixed" : hasDb ? "console" : hasEnv ? "env" : "none";
  const val: WhatsAppConfig = { token, phoneNumberId, wabaId, template, lang, mode, appSecret, verifyToken, source };
  cache = { at: Date.now(), val };
  return val;
}

export async function saveWhatsAppConfig(patch: Partial<Omit<WhatsAppConfig, "source">>, updatedBy: string) {
  const cur = await getWhatsAppConfig(true);
  const clean = (next: string | undefined, prev: string) => (next === undefined ? prev : next.trim());
  const nextVal = {
    token: clean(patch.token, cur.token),
    phoneNumberId: clean(patch.phoneNumberId, cur.phoneNumberId),
    wabaId: clean(patch.wabaId, cur.wabaId),
    template: clean(patch.template, cur.template) || "flexon_login_code",
    lang: clean(patch.lang, cur.lang) || "en",
    mode: patch.mode ?? cur.mode,
    appSecret: clean(patch.appSecret, cur.appSecret),
    verifyToken: clean(patch.verifyToken, cur.verifyToken),
  };
  const { error } = await db().from("integration_settings").upsert({ key: "whatsapp", value: nextVal, updated_by: updatedBy, updated_at: new Date().toISOString() });
  if (error) throw error;
  clearWhatsAppConfigCache();
  return getWhatsAppConfig(true);
}

export type OtpPurpose = "login" | "register" | "verify_phone" | "team_owner" | "reset_password";

const OTP_TTL_MS = 10 * 60_000;
const RESEND_COOLDOWN_SEC = 30;
const MAX_ATTEMPTS = 5;

const syntheticEmailForPhone = (phoneE164: string) => `${phoneE164.replace(/\D/g, "")}@phone.flexon.local`;

/** Issue a 6-digit WhatsApp OTP and deliver it via Meta WhatsApp Cloud API. */
export async function issueWhatsAppOtp(phoneE164: string, purpose: OtpPurpose, profileId?: string | null) {
  const cfg = await getWhatsAppConfig();
  if (!cfg.token || !cfg.phoneNumberId) {
    throw new HttpError(
      503,
      "WhatsApp OTP is not configured yet. Ask the admin to add the Meta Permanent Access Token and Phone Number ID in Console → WhatsApp & OTP.",
    );
  }

  // Cooldown check + insert happen atomically in the database (per-phone lock), so a double tap or
  // parallel requests can never issue and send more than one code inside the cooldown window.
  const code = String(randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
  const { data: rowId, error } = await db().rpc("claim_whatsapp_otp", {
    p_phone: phoneE164, p_purpose: purpose, p_code_hash: hashOtp(phoneE164, code),
    p_expires: expiresAt, p_profile: profileId ?? null, p_cooldown_sec: RESEND_COOLDOWN_SEC,
  });
  const wait = /otp_cooldown:(\d+)/.exec(error?.message ?? "");
  if (wait) throw new HttpError(429, `Wait ${Math.max(1, +wait[1])}s before requesting another WhatsApp code`);
  if (error) throw error;
  const row = { id: rowId as string };

  try {
    const msgId = await sendWhatsAppOtp(phoneE164, code, cfg);
    await db().from("whatsapp_otps").update({ meta_message_id: msgId ?? null, delivery_status: "sent" }).eq("id", row.id);
    await db().from("audit_log").insert({
      actor: profileId ?? null,
      action: "otp.whatsapp",
      entity: "whatsapp_otps",
      entity_id: msgId ?? row.id,
      data: { to: phoneE164.slice(0, -4) + "****", purpose, mode: cfg.mode },
    });
    return { sent: true, channel: "whatsapp" as const, cooldown: RESEND_COOLDOWN_SEC, expiresIn: OTP_TTL_MS / 1000, messageId: msgId ?? null };
  } catch (e) {
    const msg = (e as Error).message;
    await db().from("whatsapp_otps").update({ delivery_status: "failed", delivery_error: msg }).eq("id", row.id);
    console.error("[whatsapp-otp] send failed", { purpose, error: msg });
    // Players get a clear next step; the Meta detail stays in the logs and in whatsapp_otps.delivery_error
    throw new HttpError(502, "We couldn't send a WhatsApp code right now. Please try again in a minute, or log in with email.");
  }
}

/**
 * Verify the latest active WhatsApp OTP for a mobile number, issued for one of `purposes`
 * (a login code can never complete a registration or a password reset). Codes are single-use:
 * the code is consumed atomically, so two simultaneous submissions cannot both succeed.
 */
export async function verifyDirectWhatsAppOtp(phoneE164: string, code: string, purposes: OtpPurpose[] = ["login", "team_owner", "verify_phone"]) {
  const { data: row } = await db()
    .from("whatsapp_otps")
    .select("*")
    .eq("phone", phoneE164)
    .in("purpose", purposes)
    .is("verified_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!row) return { found: false as const };
  if (row.attempts >= MAX_ATTEMPTS) throw new HttpError(429, "Too many wrong attempts. Request a new WhatsApp code.");

  if (!verifyOtpHash(phoneE164, code, row.code_hash)) {
    await db().from("whatsapp_otps").update({ attempts: row.attempts + 1 }).eq("id", row.id);
    throw new HttpError(401, "That code is wrong or has expired");
  }

  const { data: used } = await db().from("whatsapp_otps").update({ verified_at: new Date().toISOString() })
    .eq("id", row.id).is("verified_at", null).select("id");
  if (!used?.length) throw new HttpError(401, "That code has already been used. Request a new WhatsApp code.");
  return { found: true as const, otpId: row.id as string };
}

/**
 * Ensures a Supabase Auth user exists for the verified mobile number and sets real Supabase session cookies
 * on the current response via admin magic-link token exchange (without sending any email).
 */
export async function mintPhoneSession(phoneE164: string, opts: { name?: string; email?: string }) {
  const cleanEmail = opts.email?.toLowerCase().trim() || "";
  const { data: existingProfile } = await db().from("profiles").select("id, email").eq("phone", phoneE164).maybeSingle();

  let userId: string | null = existingProfile?.id ?? null;
  let authEmail = existingProfile?.email || cleanEmail || syntheticEmailForPhone(phoneE164);

  if (userId) {
    const { data: uData } = await db().auth.admin.getUserById(userId);
    if (uData?.user?.email) authEmail = uData.user.email;
    await db().auth.admin.updateUserById(userId, { phone: phoneE164, phone_confirm: true, email_confirm: true });
  } else {
    // Check if an auth user already exists with that email or phone
    const { data: listed } = await db().auth.admin.listUsers({ perPage: 1000 });
    const match = listed?.users?.find((u) => u.phone === phoneE164 || u.phone === phoneE164.replace(/^\+/, "") || (cleanEmail && u.email === cleanEmail));
    if (match) {
      userId = match.id;
      authEmail = match.email || authEmail;
      await db().auth.admin.updateUserById(userId, { phone: phoneE164, email: authEmail, phone_confirm: true, email_confirm: true });
    } else {
      const { data: created, error: createErr } = await db().auth.admin.createUser({
        phone: phoneE164,
        email: authEmail,
        phone_confirm: true,
        email_confirm: true,
        user_metadata: { full_name: opts.name || "" },
      });
      if (createErr || !created.user) throw new HttpError(500, createErr?.message ?? "Could not create user account");
      userId = created.user.id;
    }
  }

  const { data: link, error: linkErr } = await db().auth.admin.generateLink({ type: "magiclink", email: authEmail });
  const tokenHash = link?.properties?.hashed_token;
  if (linkErr || !tokenHash) throw new HttpError(500, linkErr?.message ?? "Could not create login session");

  const sb = await userClient();
  const { data: sessionData, error: verifyErr } = await sb.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (verifyErr || !sessionData.user) throw new HttpError(500, verifyErr?.message ?? "Could not start session");

  return { userId: sessionData.user.id };
}
