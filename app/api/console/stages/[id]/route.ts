// Console: run or manually override a stage.
// POST   { action: "generate" | "next" | "challenge" }
// PATCH  { name?, kind?, seq?, status?, config?, scoring?, state? }
// DELETE (?force=1)
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { generateStage, ladderChallenge, nextRound } from "@/lib/formats/engine";

const In = z.discriminatedUnion("action", [
  z.object({ action: z.literal("generate") }),
  z.object({ action: z.literal("next") }),
  z.object({ action: z.literal("challenge"), challenger: z.string().uuid(), defender: z.string().uuid() }),
]);

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const staff = await requireStaff();
  const id = (await ctx.params).id;
  const i = await body(req, In);
  const res = i.action === "generate" ? await generateStage(id) : i.action === "next" ? await nextRound(id) : await ladderChallenge(id, i.challenger, i.defender);
  await audit(staff.profileId, "stage." + i.action, "stage", id, res);
  return ok(res);
});

const Patch = z.object({
  name: z.string().min(1).max(80).optional(),
  kind: z.string().min(1).max(40).optional(),
  seq: z.number().int().positive().optional(),
  status: z.enum(["pending", "active", "done"]).optional(),
  config: z.record(z.any()).optional(),
  scoring: z.record(z.any()).optional(),
  state: z.record(z.any()).optional(),
});

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const staff = await requireStaff();
  const id = (await ctx.params).id;
  const i = await body(req, Patch);
  const { error } = await db().from("stages").update(i).eq("id", id);
  if (error) throw error;
  await audit(staff.profileId, "stage.edit", "stage", id, i);
  return ok();
});

export const DELETE = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const staff = await requireStaff();
  const id = (await ctx.params).id;
  const force = new URL(req.url).searchParams.get("force") === "1";
  if (!force) {
    const { data: started } = await db().from("matches").select("id").eq("stage_id", id).neq("status", "upcoming").limit(1);
    if (started?.length) throw new HttpError(409, "Matches in this stage have started (pass force=1 to delete anyway)");
  }
  await db().from("matches").delete().eq("stage_id", id);
  await db().from("ties").delete().eq("stage_id", id);
  await db().from("groups").delete().eq("stage_id", id);
  await db().from("stages").delete().eq("id", id);
  await audit(staff.profileId, "stage.delete", "stage", id, { force });
  return ok();
});
