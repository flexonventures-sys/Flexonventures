// POST /api/auth/verify  { phone? | email?, code, name?, email?, gender?, dob?, locality?, rating?, role? }
// Verifies the 6-digit code (direct WhatsApp Cloud API OTP or Supabase email/SMS OTP),
// mints a Supabase session, and creates/updates the profile + verified player record.
import { z } from "zod";
import { body, clearRateLimit, clientIp, HttpError, normPhone, ok, rateLimit, route } from "@/lib/http";
import { db, userClient } from "@/lib/supabase";
import { audit } from "@/lib/session";
import { mintPhoneSession, verifyDirectWhatsAppOtp } from "@/lib/otp";

const In = z.object({
  phone: z.string().optional(),
  email: z.string().optional(),
  code: z.string().regex(/^\d{6}$/, "Enter all 6 digits"),
  name: z.string().max(120).optional(),
  gender: z.enum(["M", "F", "X"]).optional(),
  dob: z.string().date().optional().or(z.literal("")),
  locality: z.string().max(80).optional(),
  rating: z.number().min(1).max(8).optional(),
  role: z.enum(["player", "team_owner", "organiser"]).default("player"),
});

export const POST = route(async (req: Request) => {
  const i = await body(req, In);
  const phone = i.phone ? normPhone(i.phone) : "";
  const email = i.email?.toLowerCase().trim() ?? "";
  if (!phone && !email) throw new HttpError(400, "Missing mobile number or email");
  const vKey = "verify:" + (phone || email || clientIp(req));
  rateLimit(vKey, 20, 10 * 60_000);

  let uid: string;
  if (phone) {
    const direct = await verifyDirectWhatsAppOtp(phone, i.code, ["login", "team_owner"]);
    if (direct.found) {
      uid = (await mintPhoneSession(phone, { name: i.name, email })).userId;
    } else {
      const sb = await userClient();
      const { data, error } = await sb.auth.verifyOtp({ phone, token: i.code, type: "sms" });
      if (error || !data.user) throw new HttpError(401, "That code is wrong or has expired");
      uid = data.user.id;
    }
  } else {
    const sb = await userClient();
    const { data, error } = await sb.auth.verifyOtp({ email, token: i.code, type: "email" });
    if (error || !data.user) throw new HttpError(401, "That code is wrong or has expired");
    uid = data.user.id;
  }

  const now = new Date().toISOString();
  const { data: existing } = await db().from("profiles").select("id, role, full_name, email").eq("id", uid).maybeSingle();
  let role = existing?.role ?? "player";
  if (!existing) {
    const { data: teams } = phone ? await db().from("teams").select("id").eq("owner_phone", phone) : { data: [] };
    role = teams?.length ? "team_owner" : "player";
    await db().from("profiles").insert({
      id: uid,
      full_name: i.name ?? "",
      phone: phone || null,
      email: email || null,
      role,
      phone_verified_at: phone ? now : null,
    });
    if (teams?.length) await db().from("teams").update({ owner_profile: uid, owner_verified: true }).in("id", teams.map((t) => t.id));
  } else {
    const patch: Record<string, unknown> = {};
    if (phone) {
      patch.phone = phone;
      patch.phone_verified_at = now;
    }
    if (i.name && !existing.full_name) patch.full_name = i.name;
    if (email && !existing.email) patch.email = email;
    if (Object.keys(patch).length) await db().from("profiles").update(patch).eq("id", uid);
  }

  if (i.role === "organiser" && role !== "organiser" && role !== "admin") {
    await (await userClient()).auth.signOut();
    throw new HttpError(403, "This email is not registered as an organiser");
  }

  const { data: pl } = await db().from("players").select("id, code, full_name").eq("profile_id", uid).maybeSingle();
  let player = pl;
  if (!player && role !== "organiser" && role !== "admin") {
    const { data: byPhone } = phone ? await db().from("players").select("id, code, full_name").eq("phone", phone).is("profile_id", null).maybeSingle() : { data: null };
    if (byPhone) {
      await db().from("players").update({
        profile_id: uid,
        ...(i.name && { full_name: i.name }),
        ...(i.gender && { gender: i.gender }),
        ...(i.dob && { dob: i.dob }),
        ...(i.locality && { locality: i.locality }),
        ...(i.rating !== undefined && { rating: i.rating }),
        phone_verified_at: now,
      }).eq("id", byPhone.id);
      player = byPhone;
    } else {
      const { data: created } = await db().from("players").insert({
        code: "p" + uid.replace(/-/g, "").slice(0, 10),
        profile_id: uid,
        full_name: i.name || existing?.full_name || "New player",
        gender: i.gender ?? "X",
        dob: i.dob || null,
        locality: i.locality || null,
        rating: i.rating ?? 3.0,
        phone: phone || null,
        phone_verified_at: phone ? now : null,
      }).select("id, code, full_name").single();
      player = created;
    }
  } else if (player && phone) {
    await db().from("players").update({
      phone,
      phone_verified_at: now,
      ...(i.name && { full_name: i.name }),
      ...(i.gender && { gender: i.gender }),
      ...(i.dob && { dob: i.dob }),
      ...(i.locality && { locality: i.locality }),
      ...(i.rating !== undefined && { rating: i.rating }),
    }).eq("id", player.id);
  }

  clearRateLimit(vKey);
  await audit(uid, "auth.login", "profile", uid, { via: phone ? "whatsapp" : "email" });
  return ok({ role, player: player?.code ?? null, phoneVerified: Boolean(phone) });
});
