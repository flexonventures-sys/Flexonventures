import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { audit, requireStaff } from "@/lib/session";
import { db, dbConfigured } from "@/lib/supabase";

const DEFAULT_SITE_BUSINESSES = [
  {
    key: "play",
    position: 1,
    title: "FLEXON Play",
    line: "Tournaments, live court scores, draws and player ratings.",
    status: "active",
    action_label: "Open Play Hub",
  },
  {
    key: "builds",
    position: 2,
    title: "FLEXON Builds",
    line: "Turnkey pickleball & padel court construction, surfaces, lighting and fencing.",
    status: "enquire",
    action_label: "Request a Build Quote",
  },
  {
    key: "events",
    position: 3,
    title: "FLEXON Events",
    line: "Corporate leagues, club championships, brand activations and community playdays.",
    status: "enquire",
    action_label: "Plan an Event",
  },
  {
    key: "venues",
    position: 4,
    title: "FLEXON Venues",
    line: "Court booking, coaching academies and partner club network.",
    status: "coming_soon",
    action_label: "Coming soon",
  },
] as const;

const Item = z.object({
  key: z.enum(["play", "builds", "events", "venues"]),
  position: z.number().int().min(1).max(10).optional(),
  title: z.string().trim().min(2).max(80).optional(),
  line: z.string().trim().min(4).max(240).optional(),
  status: z.enum(["active", "enquire", "coming_soon"]).optional(),
  action_label: z.string().trim().max(60).optional(),
});

const PatchIn = z.union([
  Item,
  z.object({ items: z.array(Item).min(1).max(4) }),
]);

export const GET = route(async () => {
  if (!dbConfigured()) {
    return ok({ businesses: DEFAULT_SITE_BUSINESSES });
  }
  const { data, error } = await db()
    .from("site_businesses")
    .select("key, position, title, line, status, action_label, updated_at")
    .order("position", { ascending: true });
  if (error) throw error;
  return ok({ businesses: data?.length ? data : DEFAULT_SITE_BUSINESSES });
});

async function updateHandler(req: Request) {
  const staff = await requireStaff();
  const input = await body(req, PatchIn);
  const items = "items" in input ? input.items : [input];

  for (const item of items) {
    if (item.key === "play" && item.status && item.status !== "active") {
      throw new HttpError(400, "FLEXON Play must remain active.");
    }
  }

  const client = db();
  const updated: unknown[] = [];
  for (const item of items) {
    const patch: Record<string, unknown> = {
      updated_by: staff.email ?? staff.profileId,
      updated_at: new Date().toISOString(),
    };
    if (item.position !== undefined) patch.position = item.position;
    if (item.title !== undefined) patch.title = item.title;
    if (item.line !== undefined) patch.line = item.line;
    if (item.status !== undefined) patch.status = item.status;
    if (item.action_label !== undefined) patch.action_label = item.action_label;

    const { data, error } = await client
      .from("site_businesses")
      .update(patch)
      .eq("key", item.key)
      .select("key, position, title, line, status, action_label, updated_at")
      .single();
    if (error) throw error;
    updated.push(data);
    await audit(staff.profileId, "site_edit", "site_businesses", item.key, patch);
  }

  const { data: all, error: allErr } = await client
    .from("site_businesses")
    .select("key, position, title, line, status, action_label, updated_at")
    .order("position", { ascending: true });
  if (allErr) throw allErr;
  return ok({ businesses: all, updated });
}

export const PATCH = route(updateHandler);
export const PUT = route(updateHandler);
