// GET /api/auth/me — current player/owner session, WhatsApp verification status, sporting profile, and entries.
// Staff sessions (admin/organiser/referee) are never exposed in the public player view.
import { ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { caller } from "@/lib/session";
import { captaincies } from "@/lib/owner";
import { OTP_REQUIRED } from "@/lib/real";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const me = await caller();
  if (!me) return ok({ loggedIn: false, otpRequired: OTP_REQUIRED });
  if (me.role === "admin" || me.role === "organiser" || me.role === "referee") {
    return ok({ loggedIn: false, staffSession: true, otpRequired: OTP_REQUIRED });
  }
  const [{ data: prof }, { data: player }] = await Promise.all([
    db().from("profiles").select("phone, phone_verified_at, email, full_name").eq("id", me.profileId).maybeSingle(),
    db().from("players").select("id, code, full_name, gender, dob, age, locality, rating, dupr_singles, dupr_doubles, dupr_id, photo_url, phone_verified_at").eq("profile_id", me.profileId).maybeSingle(),
  ]);
  let entries: { id: string; entryNo: string; tournamentCode: string; tournamentName: string; category: string; status: string; displayName: string; amount: number }[] = [];
  if (player) {
    const { data: es } = await db()
      .from("entries")
      .select("id, entry_no, display_name, status, amount_paise, tournaments(code, name), categories(name)")
      .or(`player1_id.eq.${player.id},player2_id.eq.${player.id},submitted_by.eq.${me.profileId}`)
      .order("created_at", { ascending: false })
      .limit(30);
    const one = <X,>(v: X | X[] | null): X | null => (Array.isArray(v) ? v[0] ?? null : v);
    entries = (es ?? []).map((e) => {
      const t = one(e.tournaments as unknown as { code: string; name: string });
      const c = one(e.categories as unknown as { name: string });
      return {
        id: e.id,
        entryNo: `FX-${e.entry_no}`,
        tournamentCode: t?.code ?? "",
        tournamentName: t?.name ?? "",
        category: c?.name ?? "",
        status: e.status,
        displayName: e.display_name,
        amount: (e.amount_paise ?? 0) / 100,
      };
    });
  }
  return ok({
    loggedIn: true,
    role: me.role,
    name: me.name || player?.full_name || "",
    email: prof?.email ?? me.email,
    phone: prof?.phone ?? null,
    phoneVerified: Boolean(prof?.phone_verified_at),
    player: player ?? null,
    entries,
    // Every account logs in as a player; these are the tournaments where the organiser granted captain access
    captainOf: await captaincies(me.profileId),
    otpRequired: OTP_REQUIRED,
  });
});
