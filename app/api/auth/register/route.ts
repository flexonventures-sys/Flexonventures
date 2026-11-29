// POST /api/auth/register { name, email, password, phone? }
// Self-service player account: Supabase Auth user + profile + player card, then signs the person in.
// Every new account is a player; captain access is granted later by an organiser, per tournament.
import { z } from "zod";
import { body, clientIp, HttpError, normPhone, ok, rateLimit, route } from "@/lib/http";
import { db, userClient } from "@/lib/supabase";
import { audit } from "@/lib/session";

const In = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(200),
  phone: z.string().optional(),
});

export const POST = route(async (req: Request) => {
  const i = await body(req, In);
  rateLimit("reg:ip:" + clientIp(req), 10, 60 * 60_000);
  const email = i.email.toLowerCase();
  const digits = (i.phone ?? "").replace(/\D/g, "");
  const phone = digits ? normPhone(digits) : null;
  if (digits && !phone) throw new HttpError(400, "Enter a valid 10-digit mobile number");
  if (phone) {
    const { data: taken } = await db().from("profiles").select("id").eq("phone", phone).maybeSingle();
    if (taken) throw new HttpError(409, "That mobile is already registered. Log in instead.");
  }

  // Email is confirmed at creation so people can play straight away; the mobile is verified on WhatsApp later.
  const { data, error } = await db().auth.admin.createUser({ email, password: i.password, email_confirm: true, user_metadata: { full_name: i.name } });
  if (error) {
    if (/already|exists|registered/i.test(error.message)) throw new HttpError(409, "That email is already registered. Log in instead.");
    throw new HttpError(400, error.message);
  }
  const id = data.user.id;
  try {
    const { error: pe } = await db().from("profiles").insert({ id, full_name: i.name, email, phone, role: "player" });
    if (pe) throw pe;
    // An organiser may already have added this person as a player (by mobile): claim that card instead of duplicating
    const { data: existing } = phone ? await db().from("players").select("id").eq("phone", phone).is("profile_id", null).maybeSingle() : { data: null };
    if (existing) await db().from("players").update({ profile_id: id, full_name: i.name }).eq("id", existing.id);
    else {
      const { error: ple } = await db().from("players").insert({ code: "p" + id.replace(/-/g, "").slice(0, 10), profile_id: id, full_name: i.name, phone });
      if (ple) throw ple;
    }
  } catch (e) {
    await db().auth.admin.deleteUser(id).catch(() => {}); // no half-made accounts
    throw e;
  }

  const sb = await userClient();
  const { error: se } = await sb.auth.signInWithPassword({ email, password: i.password });
  if (se) throw new HttpError(500, "Account created, but sign-in failed. Log in with your email and password.");
  await audit(id, "auth.register", "profile", id, { email, phone: !!phone });
  return ok({ id, name: i.name }, { status: 201 });
});
