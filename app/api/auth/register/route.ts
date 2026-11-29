// POST /api/auth/register { name, phone, code, password, email? }
// Self-service player account. The WhatsApp mobile is required and must be proven first:
//   1. POST /api/auth/otp { phone, purpose: "register" }  → single-use code on WhatsApp (refused if the number has an account)
//   2. this route with that code → Supabase Auth user + profile + player card, then signs the player in.
// One mobile number = one account (checked here and enforced by a unique index on profiles.phone).
// Email is optional; without one the account signs in with mobile + password or a WhatsApp code.
import { z } from "zod";
import { body, clientIp, HttpError, normPhone, ok, rateLimit, route } from "@/lib/http";
import { db, userClient } from "@/lib/supabase";
import { audit } from "@/lib/session";
import { verifyDirectWhatsAppOtp } from "@/lib/otp";
import { OTP_REQUIRED } from "@/lib/real";

const In = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  phone: z.string().min(6, "Enter your WhatsApp mobile number"),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from WhatsApp").optional(),
  password: z.string().min(8, "Use at least 8 characters").max(200),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
});

const syntheticEmailForPhone = (phoneE164: string) => `${phoneE164.replace(/\D/g, "")}@phone.flexon.local`;

export const POST = route(async (req: Request) => {
  const i = await body(req, In);
  rateLimit("reg:ip:" + clientIp(req), 20, 60 * 60_000);
  const phone = normPhone(i.phone);
  const email = i.email ? i.email.toLowerCase() : "";

  const { data: taken } = await db().from("profiles").select("id").eq("phone", phone).maybeSingle();
  if (taken) throw new HttpError(409, "This mobile number already has an account. Log in instead.");
  if (email) {
    const { data: em } = await db().from("profiles").select("id").eq("email", email).maybeSingle();
    if (em) throw new HttpError(409, "That email already has an account. Log in instead.");
  }

  // WhatsApp verification is switchable (lib/real OTP_REQUIRED). When on, a single-use, registration-only code is required.
  let verified = false;
  if (OTP_REQUIRED || i.code) {
    if (!i.code) throw new HttpError(428, "Enter the 6-digit code we sent on WhatsApp");
    const otp = await verifyDirectWhatsAppOtp(phone, i.code, ["register"]);
    if (!otp.found) throw new HttpError(401, "That code is wrong or has expired. Request a new one.");
    verified = true;
  }

  const authEmail = email || syntheticEmailForPhone(phone);
  const { data, error } = await db().auth.admin.createUser({
    email: authEmail, phone, password: i.password, email_confirm: true, phone_confirm: verified, user_metadata: { full_name: i.name },
  });
  if (error) {
    if (/already|exists|registered/i.test(error.message)) throw new HttpError(409, "This mobile number or email already has an account. Log in instead.");
    throw new HttpError(400, error.message);
  }
  const id = data.user.id;
  const now = new Date().toISOString();
  const verifiedAt = verified ? now : null;
  try {
    const { error: pe } = await db().from("profiles").insert({ id, full_name: i.name, email: email || null, phone, phone_verified_at: verifiedAt, role: "player" });
    if (pe) throw pe.code === "23505" ? new HttpError(409, "This mobile number already has an account. Log in instead.") : pe;
    // An organiser may already have added this person as a player (by mobile): claim that card instead of duplicating
    const { data: existing } = await db().from("players").select("id").eq("phone", phone).is("profile_id", null).maybeSingle();
    if (existing) await db().from("players").update({ profile_id: id, full_name: i.name, phone_verified_at: verifiedAt }).eq("id", existing.id);
    else {
      const { error: ple } = await db().from("players").insert({ code: "p" + id.replace(/-/g, "").slice(0, 10), profile_id: id, full_name: i.name, phone, phone_verified_at: verifiedAt });
      if (ple) throw ple;
    }
    // Organiser-created teams waiting for this mobile
    await db().from("teams").update({ owner_profile: id, owner_verified: true }).eq("owner_phone", phone).is("owner_profile", null);
  } catch (e) {
    await db().auth.admin.deleteUser(id).catch(() => {}); // no half-made accounts
    throw e;
  }

  const sb = await userClient();
  const { error: se } = await sb.auth.signInWithPassword({ email: authEmail, password: i.password });
  if (se) throw new HttpError(500, "Account created, but sign-in failed. Log in with your mobile and password.");
  await audit(id, "auth.register", "profile", id, { phone: phone.slice(0, -4) + "****", email: !!email });
  return ok({ id, name: i.name }, { status: 201 });
});
