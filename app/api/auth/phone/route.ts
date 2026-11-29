// Account setup & player mobile verification on the signed-in user:
//   POST  { phone }        send 6-digit code on WhatsApp (direct Meta Cloud API or Supabase hook fallback)
//   PUT   { phone, code }  verify code, mark profile and player phone_verified_at, link owner teams
import { z } from "zod";
import { body, clientIp, HttpError, normPhone, ok, rateLimit, route } from "@/lib/http";
import { db, userClient } from "@/lib/supabase";
import { audit, requireUser } from "@/lib/session";
import { getWhatsAppConfig, issueWhatsAppOtp, verifyDirectWhatsAppOtp } from "@/lib/otp";

export const POST = route(async (req: Request) => {
  const me = await requireUser();
  const { phone } = await body(req, z.object({ phone: z.string() }));
  const p = normPhone(phone);
  rateLimit("phone:" + me.profileId + clientIp(req), 10, 10 * 60_000);
  // One mobile number = one account
  const { data: holder } = await db().from("profiles").select("id").eq("phone", p).maybeSingle();
  if (holder && holder.id !== me.profileId) throw new HttpError(409, "This mobile number is already used by another account.");

  const cfg = await getWhatsAppConfig();
  if (cfg.token && cfg.phoneNumberId) {
    return ok(await issueWhatsAppOtp(p, "verify_phone", me.profileId));
  }
  if (!process.env.SEND_SMS_HOOK_SECRET) {
    throw new HttpError(
      503,
      "WhatsApp OTP delivery is not configured yet. Ask the admin to add the Meta Permanent Access Token and Phone Number ID in Console → WhatsApp & OTP.",
    );
  }
  const { error } = await (await userClient()).auth.updateUser({ phone: p });
  if (error) throw new HttpError(error.status === 429 ? 429 : 400, error.message);
  return ok({ sent: true, channel: "whatsapp" });
});

export const PUT = route(async (req: Request) => {
  const me = await requireUser();
  const i = await body(req, z.object({ phone: z.string(), code: z.string().regex(/^\d{6}$/, "Enter all 6 digits") }));
  const p = normPhone(i.phone);
  const { data: holder } = await db().from("profiles").select("id").eq("phone", p).maybeSingle();
  if (holder && holder.id !== me.profileId) throw new HttpError(409, "This mobile number is already used by another account.");

  const direct = await verifyDirectWhatsAppOtp(p, i.code, ["verify_phone"]);
  if (!direct.found) {
    const { data, error } = await (await userClient()).auth.verifyOtp({ phone: p, token: i.code, type: "phone_change" });
    if (error || !data.user) throw new HttpError(401, "That code is wrong or has expired");
  } else {
    await db().auth.admin.updateUserById(me.profileId, { phone: p, phone_confirm: true }).catch(() => {});
  }

  const now = new Date().toISOString();
  await db().from("profiles").update({ phone: p, phone_verified_at: now }).eq("id", me.profileId);
  await db().from("players").update({ phone: p, phone_verified_at: now }).eq("profile_id", me.profileId);
  await db().from("teams").update({ owner_profile: me.profileId, owner_verified: true }).eq("owner_phone", p).is("owner_profile", null);
  await audit(me.profileId, "auth.phone_verified", "profile", me.profileId);
  return ok({ verified: true, phone: p });
});
