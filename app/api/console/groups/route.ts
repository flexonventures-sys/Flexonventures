// Console: manual pool/group management (outside automatic snake-seeding).
// POST   { stage, name, members?: [entryIds], rebuildMatches?: boolean }
// PATCH  { id, name?, members?: [entryIds], sort?, rebuildMatches?: boolean }
// DELETE { id, force?: boolean }
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { rebuildGroupMatches } from "@/lib/formats/engine";

const Create = z.object({
  stage: z.string().uuid(),
  name: z.string().min(1).max(60),
  members: z.array(z.string().uuid()).default([]),
  rebuildMatches: z.boolean().default(false),
});

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, Create);
  const { data: st } = await db().from("stages").select("id, category_id").eq("id", i.stage).maybeSingle();
  if (!st) throw new HttpError(404, "Stage not found");
  const { count } = await db().from("groups").select("id", { count: "exact", head: true }).eq("stage_id", st.id);
  const { data: g, error } = await db().from("groups").insert({
    category_id: st.category_id, stage_id: st.id, name: i.name.trim(), sort: count ?? 0,
  }).select("id").single();
  if (error) throw error;
  if (i.members.length) {
    await db().from("group_members").insert(i.members.map((e) => ({ group_id: g.id, entry_id: e })));
  }
  let created = 0;
  if (i.rebuildMatches && i.members.length >= 2) created = (await rebuildGroupMatches(g.id)).created;
  await audit(staff.profileId, "group.create", "group", g.id, i);
  return ok({ id: g.id, created }, { status: 201 });
});

const Edit = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(60).optional(),
  sort: z.number().int().min(0).optional(),
  members: z.array(z.string().uuid()).optional(),
  rebuildMatches: z.boolean().default(false),
});

export const PATCH = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, Edit);
  const { data: g } = await db().from("groups").select("id, stage_id").eq("id", i.id).maybeSingle();
  if (!g) throw new HttpError(404, "Group not found");
  if (i.name !== undefined || i.sort !== undefined) {
    await db().from("groups").update({ ...(i.name !== undefined && { name: i.name.trim() }), ...(i.sort !== undefined && { sort: i.sort }) }).eq("id", g.id);
  }
  if (i.members !== undefined) {
    await db().from("group_members").delete().eq("group_id", g.id);
    if (i.members.length) {
      await db().from("group_members").insert(i.members.map((e) => ({ group_id: g.id, entry_id: e })));
    }
  }
  let created: number | undefined;
  if (i.rebuildMatches) created = (await rebuildGroupMatches(g.id)).created;
  await audit(staff.profileId, "group.edit", "group", g.id, i);
  return ok({ ok: true, ...(created !== undefined && { created }) });
});

export const DELETE = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, z.object({ id: z.string().uuid(), force: z.boolean().default(false) }));
  if (!i.force) {
    const { data: started } = await db().from("matches").select("id").eq("group_id", i.id).neq("status", "upcoming").limit(1);
    if (started?.length) throw new HttpError(409, "Matches in this group have started (pass force=true to override)");
  }
  await db().from("matches").delete().eq("group_id", i.id);
  await db().from("groups").delete().eq("id", i.id);
  await audit(staff.profileId, "group.delete", "group", i.id, i);
  return ok();
});
