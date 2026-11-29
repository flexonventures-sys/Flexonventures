// Console: full tournament detail (staff view), edit any tournament settings, delete.
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { tournamentDetail } from "@/lib/console";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ code: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  await requireStaff();
  return ok(await tournamentDetail((await ctx.params).code, { staff: true }));
});

const Patch = z.object({
  name: z.string().min(3).max(80).optional(),
  status: z.enum(["draft", "upcoming", "live", "done", "cancelled"]).optional(),
  type: z.enum(["singles", "doubles", "league"]).optional(),
  start_date: z.string().date().optional(),
  end_date: z.string().date().optional(),
  venue: z.string().max(120).optional(),
  courts: z.number().int().min(1).max(64).optional(),
  rules: z.string().max(5000).nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
  approval: z.enum(["auto", "manual"]).optional(),
  when_full: z.enum(["waitlist", "close"]).optional(),
  refund_policy: z.enum(["until", "org", "none"]).optional(),
  find_partner: z.boolean().optional(),
  online_payment: z.boolean().optional(),
  reg_open: z.string().date().nullable().optional(),
  reg_close: z.string().date().nullable().optional(),
  capacity: z.number().int().positive().nullable().optional(),
  fee: z.number().min(0).optional(),
  fee_unit: z.string().max(30).optional(),
  progress_step: z.number().int().min(0).max(6).optional(),
  // test/demo events are hidden from captain and registration pickers
  is_test: z.boolean().optional(),
  // organiser's extra registration questions (profile details are always filled in automatically)
  form_fields: z.array(z.object({
    key: z.string().regex(/^[a-z0-9_]{1,30}$/), label: z.string().trim().min(2).max(120),
    type: z.enum(["text", "select", "yesno", "number"]), mode: z.enum(["required", "optional", "off"]),
    options: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  })).max(15).optional(),
});

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const staff = await requireStaff();
  const code = (await ctx.params).code;
  const { fee, venue, ...i } = await body(req, Patch);
  const { data: t } = await db().from("tournaments").select("id, org_id, courts").eq("code", code).maybeSingle();
  if (!t) throw new HttpError(404, "Tournament not found");

  let venueId: string | undefined;
  if (venue !== undefined && venue.trim()) {
    const [vName, ...vAddr] = venue.split(",");
    let { data: v } = await db().from("venues").select("id").eq("name", vName.trim()).maybeSingle();
    if (!v) v = (await db().from("venues").insert({ org_id: t.org_id, name: vName.trim(), address: vAddr.join(",").trim() || null }).select("id").single()).data;
    if (v) venueId = v.id;
  }

  const { error } = await db().from("tournaments").update({
    ...i,
    ...(venueId && { venue_id: venueId }),
    ...(fee !== undefined && { fee_paise: Math.round(fee * 100), ...(i.online_payment === undefined && { online_payment: fee > 0 }) }),
  }).eq("id", t.id);
  if (error) throw error;

  if (i.courts && i.courts > t.courts) {
    await db().from("courts").upsert(Array.from({ length: i.courts }, (_, n) => ({ tournament_id: t.id, number: n + 1 })), { onConflict: "tournament_id,number", ignoreDuplicates: true });
  }
  await audit(staff.profileId, "tournament.edit", "tournament", code, { ...i, fee, venue });
  return ok();
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const staff = await requireStaff();
  if (staff.role !== "admin") throw new HttpError(403, "Only admins can delete tournaments");
  const code = (await ctx.params).code;
  const { data: paid } = await db().from("payments").select("id, entries!inner(tournaments!inner(code))").eq("entries.tournaments.code", code).eq("status", "paid").limit(1);
  if (paid?.length) throw new HttpError(409, "This tournament has paid entries. Refund them or cancel the tournament instead.");
  await db().from("tournaments").delete().eq("code", code);
  await audit(staff.profileId, "tournament.delete", "tournament", code);
  return ok();
});
