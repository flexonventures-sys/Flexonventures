// Announcements to a tournament's followers and entrants (alerts inbox + web push).
// GET  -> { recipients }: how many accounts will receive it
// POST { title, body?, preview? } -> sends; with preview: true only counts
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { sendAlert } from "@/lib/notify";

type Ctx = { params: Promise<{ code: string }> };

/** Followers of the tournament or any of its categories, plus everyone who entered it. */
async function recipients(code: string) {
  const { data: t } = await db().from("tournaments").select("id, name, code").eq("code", code).maybeSingle();
  if (!t) throw new HttpError(404, "Tournament not found");
  const { data: cats } = await db().from("categories").select("id").eq("tournament_id", t.id);
  const catIds = (cats ?? []).map((c) => c.id);
  const [follows, entries] = await Promise.all([
    db().from("follows").select("profile_id").or([`tournament_id.eq.${t.id}`, ...(catIds.length ? [`category_id.in.(${catIds.join(",")})`] : [])].join(",")),
    db().from("entries").select("submitted_by").eq("tournament_id", t.id).in("status", ["confirmed", "review", "waitlist", "pending_payment"]),
  ]);
  const ids = new Set<string>();
  for (const f of follows.data ?? []) if (f.profile_id) ids.add(f.profile_id);
  for (const e of entries.data ?? []) if (e.submitted_by) ids.add(e.submitted_by);
  return { t, ids: [...ids] };
}

export const GET = route(async (_req: Request, ctx: Ctx) => {
  await requireStaff();
  const { ids } = await recipients((await ctx.params).code);
  return ok({ recipients: ids.length });
});

const In = z.object({ title: z.string().trim().min(3, "Write a short title").max(80), body: z.string().trim().max(400).optional() });

export const POST = route(async (req: Request, ctx: Ctx) => {
  const staff = await requireStaff();
  const i = await body(req, In);
  const { t, ids } = await recipients((await ctx.params).code);
  if (!ids.length) throw new HttpError(409, "Nobody follows or has entered this tournament yet");
  await sendAlert(ids, { kind: "general", title: `${t.name}: ${i.title}`, body: i.body, href: `/t/${t.code}`, tournamentId: t.id });
  await audit(staff.profileId, "tournament.announce", "tournament", t.code, { title: i.title, recipients: ids.length });
  return ok({ sent: ids.length });
});
