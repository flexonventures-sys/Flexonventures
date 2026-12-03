// Console: the organiser's review queue across tournaments.
// GET -> entries waiting for a decision (review / waitlist) and refunds not yet settled.
// Decisions go through PATCH /api/entries/:id and POST /api/refunds/:id.
import { ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { requireStaff } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireStaff();
  const [entries, refunds, paid, done, cats] = await Promise.all([
    db().from("entries")
      .select("id, entry_no, display_name, status, amount_paise, created_at, tournaments!inner(code, name, status, is_test), categories(name)")
      .in("status", ["review", "waitlist"])
      .in("tournaments.status", ["upcoming", "live"])
      .order("created_at"),
    db().from("refunds")
      .select("id, amount_paise, reason, status, created_at, entries(display_name, tournaments(code, name))")
      .in("status", ["requested", "processing"])
      .order("created_at"),
    // Money strip: payments taken (still paid or since refunded) and refunds settled, across real tournaments.
    db().from("payments").select("amount_paise, status, entries!inner(tournaments!inner(is_test))").in("status", ["paid", "refunded"]).eq("entries.tournaments.is_test", false),
    db().from("refunds").select("amount_paise, entries!inner(tournaments!inner(is_test))").eq("status", "done").eq("entries.tournaments.is_test", false),
    // Places taken per category of tournaments still taking or running entries.
    db().from("categories").select("id, name, capacity, tournaments!inner(name, status, is_test), entries(status)").in("tournaments.status", ["upcoming", "live"]).eq("tournaments.is_test", false),
  ]);
  for (const r of [paid, done, cats]) if (r.error) throw r.error;
  if (entries.error) throw entries.error;
  if (refunds.error) throw refunds.error;
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x) ?? null;
  const sum = (rows: { amount_paise: number }[] | null) => (rows ?? []).reduce((s, r) => s + (r.amount_paise ?? 0), 0);
  return ok({
    money: { collected_paise: sum(paid.data), refunded_paise: sum(done.data) },
    places: (cats.data ?? []).map((c: any) => ({
      id: c.id, name: c.name, tournament: one(c.tournaments)?.name ?? "", capacity: c.capacity,
      taken: (c.entries ?? []).filter((e: { status: string }) => e.status === "confirmed").length,
    })),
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
