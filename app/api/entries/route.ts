// POST /api/entries  — a logged-in player enters a tournament (proposal section 4 "Entering").
// Uses category.participant ("player" | "pair" | "team") so individual mixers/singles,
// doubles pairs, and team leagues all work cleanly with every format in the catalog.
import { z } from "zod";
import { body, HttpError, normPhone, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireUser } from "@/lib/session";
import { razorpay } from "@/lib/razorpay";
import { OTP_REQUIRED, PROFILE_KEYS } from "@/lib/real";

const In = z.object({
  tournament: z.string(),
  category: z.string().optional(),
  partnerName: z.string().max(120).optional(),
  partnerPhone: z.string().optional(),
  teamName: z.string().max(80).optional(),
  findPartner: z.boolean().default(false),
  rulesAccepted: z.literal(true, { errorMap: () => ({ message: "Tick the box to accept the rules" }) }),
  answers: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
});

type Field = { key: string; label: string; type: string; mode: "required" | "optional" | "off"; options?: string[] };

export const POST = route(async (req: Request) => {
  const me = await requireUser();
  const i = await body(req, In);
  const { data: t } = await db().from("tournaments").select("*").eq("code", i.tournament).maybeSingle();
  if (!t || t.status === "draft") throw new HttpError(404, "Tournament not found");
  const today = new Date().toISOString().slice(0, 10);
  if (t.status !== "upcoming" || t.progress_step > 2 || (t.reg_open && t.reg_open > today) || (t.reg_close && t.reg_close < today))
    throw new HttpError(409, "Entries are closed for this tournament");

  const { data: cat } = i.category
    ? await db().from("categories").select("*").eq("tournament_id", t.id).eq("name", i.category).maybeSingle()
    : await db().from("categories").select("*").eq("tournament_id", t.id).order("sort").limit(1).maybeSingle();
  if (!cat) throw new HttpError(400, "Pick a category");

  const fields = (t.form_fields ?? []) as Field[];
  const answers: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.mode === "off" || PROFILE_KEYS.has(f.key)) continue; // profile details are filled in below
    const v = i.answers[f.key];
    if (f.mode === "required" && (v === undefined || v === null || v === "")) throw new HttpError(400, `${f.label} is required`);
    if (v !== undefined && f.options && !f.options.includes(String(v))) throw new HttpError(400, `Pick a valid ${f.label}`);
    if (v !== undefined) answers[f.key] = v;
  }
  for (const k of ["email", "dob", "tshirt", "dupr", "gender"]) {
    if (i.answers[k] !== undefined && i.answers[k] !== null && i.answers[k] !== "") answers[k] = i.answers[k];
  }

  const { data: prof } = await db().from("profiles").select("phone_verified_at").eq("id", me.profileId).maybeSingle();
  const { data: player } = await db().from("players").select("id, full_name").eq("profile_id", me.profileId).maybeSingle();
  if (!player) throw new HttpError(400, "Create your player profile first");
  if (OTP_REQUIRED && !prof?.phone_verified_at) throw new HttpError(400, "Verify your mobile on WhatsApp first");
  // Registration details come from the profile, so players never type them twice
  const { data: pp } = await db().from("players").select("gender, age, dob, dupr_singles, dupr_doubles, dupr_id").eq("id", player.id).maybeSingle();
  const { data: pe } = await db().from("profiles").select("email, phone").eq("id", me.profileId).maybeSingle();
  Object.assign(answers, Object.fromEntries(Object.entries({ email: pe?.email, phone: pe?.phone, gender: pp?.gender, age: pp?.age, dob: pp?.dob, dupr_singles: pp?.dupr_singles, dupr_doubles: pp?.dupr_doubles, dupr_id: pp?.dupr_id }).filter(([, v]) => v !== null && v !== undefined && v !== "")));

  // Sync optional registration profile updates onto player/profile
  const playerPatch: Record<string, unknown> = {};
  if (typeof i.answers.gender === "string" && ["M", "F", "X"].includes(i.answers.gender)) playerPatch.gender = i.answers.gender;
  if (typeof i.answers.dob === "string" && /^\d{4}-\d{2}-\d{2}$/.test(i.answers.dob)) playerPatch.dob = i.answers.dob;
  if (Object.keys(playerPatch).length) await db().from("players").update(playerPatch).eq("id", player.id);

  const participant = (cat.participant ?? (cat.kind === "league" ? "team" : cat.kind === "singles" ? "player" : "pair")) as "player" | "pair" | "team";
  const league = participant === "team";
  let partnerId: string | null = null, teamId: string | null = null, display = player.full_name;
  let playerIds: string[] = [player.id];

  if (league) {
    // Teams and their captains are created only by the organiser (Console → Team captains)
    throw new HttpError(403, "Team entries are set up by the organiser. Ask them to add your team and captain.");
  } else if (participant === "pair" && !i.findPartner) {
    if (!i.partnerName?.trim() || !i.partnerPhone?.trim()) throw new HttpError(400, "Add your partner, or ask to be paired");
    const phone = normPhone(i.partnerPhone);
    if (phone === me.phone) throw new HttpError(400, "Partner mobile cannot be your own number");
    const { data: existing } = await db().from("players").select("id, full_name").eq("phone", phone).maybeSingle();
    const partner = existing ?? (await db().from("players").insert({
      code: "p" + crypto.randomUUID().replace(/-/g, "").slice(0, 10), full_name: i.partnerName.trim(), phone,
    }).select("id, full_name").single()).data!;
    partnerId = partner.id;
    playerIds = [player.id, partner.id];
    display = `${player.full_name} and ${partner.full_name}`;
  }

  const { data: dup } = await db().from("entries").select("id").eq("category_id", cat.id)
    .or(`player1_id.eq.${player.id},player2_id.eq.${player.id}`).not("status", "in", "(rejected,withdrawn)").limit(1);
  if (dup?.length && !league) throw new HttpError(409, "You are already entered in this category");

  const cap = league ? t.team_count ?? cat.capacity : cat.capacity ?? t.capacity;
  let full = false;
  if (cap) {
    const { count } = await db().from("entries").select("id", { count: "exact", head: true })
      .eq("category_id", cat.id).in("status", ["confirmed", "review", "pending_payment"]);
    full = (count ?? 0) >= cap;
    if (full && t.when_full === "close") throw new HttpError(409, "This category is full");
  }

  const amount = full ? 0 : t.online_payment && t.fee_paise > 0 ? t.fee_paise : 0;
  const status = full ? "waitlist" : amount > 0 ? "pending_payment" : t.approval === "auto" ? "confirmed" : "review";
  const { data: entry, error } = await db().from("entries").insert({
    tournament_id: t.id, category_id: cat.id, team_id: teamId, player1_id: player.id, player2_id: partnerId, player_ids: playerIds,
    display_name: display, status, amount_paise: t.fee_paise, form_answers: answers, looking_for_partner: i.findPartner,
    rules_accepted: true, submitted_by: me.profileId, contact_phone: me.phone,
  }).select("id, entry_no").single();
  if (error) throw error;
  await audit(me.profileId, "entry.create", "entry", entry.id, { tournament: t.code, category: cat.name, status });

  if (status !== "pending_payment") return ok({ entry: entry.id, entryNo: `FX-${entry.entry_no}`, status });

  const order = await razorpay().orders.create({
    amount, currency: "INR", receipt: `FX-${entry.entry_no}`,
    notes: { entry_id: entry.id, tournament: t.code, category: cat.name },
  });
  await db().from("payments").insert({ entry_id: entry.id, amount_paise: amount, razorpay_order_id: order.id, status: "created" });
  return ok({
    entry: entry.id, entryNo: `FX-${entry.entry_no}`, status,
    order: { id: order.id, amount: order.amount }, keyId: process.env.RAZORPAY_KEY_ID,
    description: `${t.name}, ${cat.name}`,
  });
});
