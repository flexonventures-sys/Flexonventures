// Console: the organiser's review queue across tournaments.
// GET -> entries waiting for a decision (review / waitlist) and refunds not yet settled.
// Decisions go through PATCH /api/entries/:id and POST /api/refunds/:id.
import { ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { requireStaff } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireStaff();
  const [entries, refunds] = await Promise.all([
    db().from("entries")
      .select("id, entry_no, display_name, status, amount_paise, created_at, tournaments!inner(code, name, status, is_test), categories(name)")
      .in("status", ["review", "waitlist"])
      .in("tournaments.status", ["upcoming", "live"])
      .order("created_at"),
    db().from("refunds")
      .select("id, amount_paise, reason, status, created_at, entries(display_name, tournaments(code, name))")
      .in("status", ["requested", "processing"])
      .order("created_at"),
  ]);
  if (entries.error) throw entries.error;
  if (refunds.error) throw refunds.error;
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x) ?? null;
  return ok({
    entries: (entries.data ?? []).map((e: any) => ({
      id: e.id, no: e.entry_no, name: e.display_name, status: e.status, amount_paise: e.amount_paise, at: e.created_at,
      tournament: one(e.tournaments), category: one(e.categories)?.name ?? null,
    })),
    refunds: (refunds.data ?? []).map((r: any) => {
      const e = one(r.entries);
      return { id: r.id, amount_paise: r.amount_paise, reason: r.reason, status: r.status, at: r.created_at, name: e?.display_name ?? "", tournament: one(e?.tournaments) };
    }),
  });
});
