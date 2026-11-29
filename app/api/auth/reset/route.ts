// POST /api/auth/reset { phone, code, password }
// Forgotten password: 1. POST /api/auth/otp { phone, purpose: "reset_password" } sends a single-use code on WhatsApp
// (nothing is sent for a number with no account); 2. this route sets the new password and signs the player in.
import { z } from "zod";
import { body, clientIp, HttpError, normPhone, ok, rateLimit, route } from "@/lib/http";
import { db, userClient } from "@/lib/supabase";
import { audit } from "@/lib/session";
import { verifyDirectWhatsAppOtp } from "@/lib/otp";

const In = z.object({
  phone: z.string().min(6, "Enter your WhatsApp mobile number"),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from WhatsApp"),
  password: z.string().min(8, "Use at least 8 characters").max(200),
});

export const POST = route(async (req: Request) => {
  const i = await body(req, In);
  rateLimit("reset:ip:" + clientIp(req), 20, 60 * 60_000);
  const phone = normPhone(i.phone);
  const { data: holder } = await db().from("profiles").select("id, role").eq("phone", phone).maybeSingle();
  if (!holder) throw new HttpError(404, "No account uses this mobile number. Create an account instead.");
  if (holder.role === "referee") throw new HttpError(403, "This account cannot reset its password here");

  const otp = await verifyDirectWhatsAppOtp(phone, i.code, ["reset_password"]);
  if (!otp.found) throw new HttpError(401, "That code is wrong or has expired. Request a new one.");

  const { data: u, error } = await db().auth.admin.updateUserById(holder.id, { password: i.password });
  if (error || !u.user?.email) throw new HttpError(500, "Could not update the password. Try again.");
  const { error: se } = await (await userClient()).auth.signInWithPassword({ email: u.user.email, password: i.password });
  if (se) throw new HttpError(500, "Password changed, but sign-in failed. Log in with your new password.");
  await audit(holder.id, "auth.password_reset", "profile", holder.id, { via: "whatsapp" });
  return ok({ reset: true });
});
