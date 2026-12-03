// GET /api/console/audit?code=<tournament>&limit=  -> the activity log ("History"), newest first.
// Tournament, match (codes start with the tournament code) and court actions; without a code, everything.
import { ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { requireStaff } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  await requireStaff();
  const u = new URL(req.url);
  const code = (u.searchParams.get("code") ?? "").replace(/[^a-z0-9_-]/gi, "");
  const limit = Math.min(Number(u.searchParams.get("limit")) || 100, 300);
  let q = db().from("audit_log").select("id, actor, action, entity, entity_id, data, created_at").order("created_at", { ascending: false }).limit(limit);
  if (code) {
    const { data: t } = await db().from("tournaments").select("id").eq("code", code).maybeSingle();
    const { data: courts } = t ? await db().from("courts").select("id").eq("tournament_id", t.id) : { data: [] };
    const ors = [`entity_id.eq.${code}`, `entity_id.like.${code}-%`, ...(courts ?? []).map((c) => `entity_id.eq.${c.id}`)];
    q = q.or(ors.join(","));
  }
  const { data, error } = await q;
  if (error) throw error;
  const actors = [...new Set((data ?? []).map((r) => r.actor).filter(Boolean))] as string[];
  const { data: people } = actors.length ? await db().from("profiles").select("id, full_name, email").in("id", actors) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id, p.full_name || p.email || "Admin"]));
  return ok({
    items: (data ?? []).map((r) => ({ id: r.id, at: r.created_at, action: r.action, entity: r.entity, ref: r.entity_id, data: r.data, by: r.actor ? name.get(r.actor) ?? "Admin" : (r.data as { by?: string } | null)?.by ?? "System" })),
  });
});
