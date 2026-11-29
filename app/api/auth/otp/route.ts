// POST /api/auth/otp  { phone? | email?, channel?: "whatsapp"|"sms", role?: "player"|"team_owner"|"organiser", purpose? }
// Sends a 6-digit login/verification code:
//   - Mobile (WhatsApp): uses Meta WhatsApp Cloud API directly (via whatsapp_otps) when configured,
//     or falls back to Supabase Auth's Send SMS hook when SEND_SMS_HOOK_SECRET is configured.
//   - Email: uses Supabase Auth email OTP.
import { captainActive } from "@/lib/captain";
import { z } from "zod";
import { body, clientIp, HttpError, normPhone, ok, rateLimit, route } from "@/lib/http";
import { db, userClient } from "@/lib/supabase";
import { getWhatsAppConfig, issueWhatsAppOtp } from "@/lib/otp";
import { caller } from "@/lib/session";

const In = z.object({
  phone: z.string().optional(),
  email: z.string().email("Enter a valid email").optional().or(z.literal("")),
  channel: z.enum(["whatsapp", "sms"]).default("whatsapp"),
  role: z.enum(["player", "team_owner", "organiser"]).default("player"),
  purpose: z.enum(["login", "register", "verify_phone", "team_owner", "reset_password"]).optional(),
});

export const POST = route(async (req: Request) => {
  const i = await body(req, In);
  const phone = i.phone ? normPhone(i.phone) : "";
  const email = i.email?.toLowerCase().trim() ?? "";
  if (!phone && !email) throw new HttpError(400, "Enter your mobile number or email");
  rateLimit("otp:ip:" + clientIp(req), 60, 15 * 60_000);
  rateLimit("otp:to:" + (phone || email), 10, 10 * 60_000);

  // Players: one mobile number = one account. A login or reset for a number with no account sends
  // nothing and tells the app to open registration; registering a number that has an account is refused.
  if (phone && i.role === "player") {
    const purpose = i.purpose ?? "login";
    const { data: holder } = await db().from("profiles").select("id").eq("phone", phone).maybeSingle();
    if ((purpose === "login" || purpose === "reset_password") && !holder) return ok({ needsRegister: true, phone });
    if (purpose === "register" && holder) throw new HttpError(409, "This mobile number already has an account. Log in instead.");
    if (purpose === "verify_phone" && holder) {
      const me = await caller();
      if (!me || me.profileId !== holder.id) throw new HttpError(409, "This mobile number is already used by another account.");
    }
  }

  if (i.role === "organiser") {
    if (!email) throw new HttpError(400, "Organisers log in with their work email");
    const { data } = await db().from("profiles").select("id").eq("email", email).in("role", ["organiser", "admin"]).maybeSingle();
    if (!data) return ok({ sent: true });
  }
  if (i.role === "team_owner") {
    if (!phone) throw new HttpError(400, "Team owners log in with their registered mobile");
    const { data } = await db().from("teams").select("owner_access, owner_until").eq("owner_phone", phone);
    if (!(data ?? []).some((t) => captainActive(t))) return ok({ sent: true, channel: "whatsapp" });
  }

  if (phone) {
    const cfg = await getWhatsAppConfig();
    if (cfg.token && cfg.phoneNumberId) {
      const purpose = i.purpose ?? (i.role === "team_owner" ? "team_owner" : "login");
      return ok(await issueWhatsAppOtp(phone, purpose));
    }
    if (!process.env.SEND_SMS_HOOK_SECRET) {
      throw new HttpError(
        503,
        "WhatsApp OTP delivery is not configured yet. Ask the admin to add the Meta Permanent Access Token and Phone Number ID in Console → WhatsApp & OTP.",
      );
    }
    const sb = await userClient();
    const { error } = await sb.auth.signInWithOtp({ phone, options: { channel: "sms", shouldCreateUser: true } });
    if (error) throw new HttpError(error.status === 429 ? 429 : 400, error.message);
    return ok({ sent: true, channel: "whatsapp" });
  }

  const sb = await userClient();
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: i.role !== "organiser" } });
  if (error) throw new HttpError(error.status === 429 ? 429 : 400, error.message);
  return ok({ sent: true, channel: "email" });
});
