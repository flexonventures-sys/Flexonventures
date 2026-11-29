// GET /api/tournaments/:code/entry — the signed-in player's registration form for a tournament:
// categories they can enter (by each category's format: singles / pairs; team entries are organiser-only),
// their profile details (filled in automatically), the organiser's extra questions, and what is missing.
import { HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { requireUser } from "@/lib/session";
import { formatById } from "@/lib/formats/catalog";
import { OTP_REQUIRED, PROFILE_KEYS } from "@/lib/real";

export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const me = await requireUser();
  const code = (await ctx.params).code;
  const { data: t } = await db().from("tournaments")
    .select("id, code, name, status, progress_step, start_date, end_date, reg_open, reg_close, fee_paise, fee_unit, find_partner, form_fields, rules, approval, venues(name)")
    .eq("code", code).maybeSingle();
  if (!t || t.status === "draft") throw new HttpError(404, "Tournament not found");
  const today = new Date().toISOString().slice(0, 10);
  const open = t.status === "upcoming" && (t.progress_step ?? 0) <= 2 && (!t.reg_open || t.reg_open <= today) && (!t.reg_close || t.reg_close >= today);

  const [{ data: cats }, { data: prof }, { data: player }] = await Promise.all([
    db().from("categories").select("id, name, kind, participant, format_id, capacity, sort").eq("tournament_id", t.id).order("sort"),
    db().from("profiles").select("full_name, email, phone, phone_verified_at").eq("id", me.profileId).maybeSingle(),
    db().from("players").select("id, full_name, gender, age, dob, dupr_singles, dupr_doubles, dupr_id, photo_url").eq("profile_id", me.profileId).maybeSingle(),
  ]);
  const { data: mine } = player
    ? await db().from("entries").select("category_id, status, entry_no").eq("tournament_id", t.id).or(`player1_id.eq.${player.id},player2_id.eq.${player.id}`).not("status", "in", "(rejected,withdrawn)")
    : { data: [] };
  const counts = new Map<string, number>();
  const { data: es } = await db().from("entries").select("category_id").eq("tournament_id", t.id).in("status", ["confirmed", "pending_payment", "review"]);
  for (const e of es ?? []) counts.set(e.category_id, (counts.get(e.category_id) ?? 0) + 1);

  const categories = (cats ?? []).map((c) => {
    const participant = (c.participant ?? (c.kind === "league" ? "team" : c.kind === "singles" ? "player" : "pair")) as "player" | "pair" | "team";
    const entered = (mine ?? []).find((m) => m.category_id === c.id);
    const taken = counts.get(c.id) ?? 0;
    return {
      name: c.name, participant, format: formatById(c.format_id)?.name ?? "Custom",
      capacity: c.capacity, taken, full: !!c.capacity && taken >= c.capacity,
      entered: entered ? { status: entered.status, entryNo: `FX-${entered.entry_no}` } : null,
      selfEntry: participant !== "team",
    };
  });
  const questions = ((t.form_fields ?? []) as { key: string; label: string; type: string; mode: string; options?: string[] }[])
    .filter((f) => f.mode !== "off" && !PROFILE_KEYS.has(f.key));
  const missing = [
    OTP_REQUIRED && !prof?.phone_verified_at && "verify your WhatsApp number",
    !player?.age && "add your age",
    !(player?.gender && player.gender !== "X") && !player?.age && "add your sex",
  ].filter(Boolean) as string[];

  return ok({
    tournament: { code: t.code, name: t.name, start: t.start_date, end: t.end_date, venue: (Array.isArray(t.venues) ? t.venues[0] : t.venues)?.name ?? "",
      fee: (t.fee_paise ?? 0) / 100, feeUnit: t.fee_unit, findPartner: t.find_partner, rules: t.rules, approval: t.approval },
    open, categories, questions,
    profile: {
      name: prof?.full_name || player?.full_name || "", phone: prof?.phone ?? null, phoneVerified: !!prof?.phone_verified_at, email: prof?.email ?? null,
      age: player?.age ?? null, gender: player?.gender ?? null, duprSingles: player?.dupr_singles ?? null, duprDoubles: player?.dupr_doubles ?? null, duprId: player?.dupr_id ?? null, photo: player?.photo_url ?? null,
    },
    missing,
  });
});
