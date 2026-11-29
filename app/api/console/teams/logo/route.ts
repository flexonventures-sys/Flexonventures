// POST multipart { team, logo } (staff) → team logo in the public team-logos bucket; DELETE { team } removes it.
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const form = await req.formData().catch(() => { throw new HttpError(400, "Expected a logo upload"); });
  const teamId = String(form.get("team") ?? "");
  const file = form.get("logo");
  if (!/^[0-9a-f-]{36}$/.test(teamId)) throw new HttpError(400, "Missing team");
  if (!(file instanceof File) || !file.size) throw new HttpError(400, "Choose a logo");
  const ext = TYPES[file.type];
  if (!ext) throw new HttpError(400, "Use a JPG, PNG or WebP logo");
  if (file.size > 2 * 1024 * 1024) throw new HttpError(400, "Logo must be under 2 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sig = (n: number[]) => n.every((b, k) => bytes[k] === b);
  const real = sig([0xff, 0xd8, 0xff]) ? "jpg" : sig([0x89, 0x50, 0x4e, 0x47]) ? "png" : sig([0x52, 0x49, 0x46, 0x46]) && bytes[8] === 0x57 ? "webp" : null;
  if (real !== ext) throw new HttpError(400, "That file is not a valid image");
  const { data: team } = await db().from("teams").select("id").eq("id", teamId).maybeSingle();
  if (!team) throw new HttpError(404, "Team not found");
  const store = db().storage.from("team-logos");
  const path = `${teamId}/${Date.now()}.${ext}`;
  const { error } = await store.upload(path, bytes, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw new HttpError(500, "Upload failed: " + error.message);
  const url = store.getPublicUrl(path).data.publicUrl;
  await db().from("teams").update({ crest_url: url }).eq("id", teamId);
  const { data: old } = await store.list(teamId);
  const stale = (old ?? []).map((o) => `${teamId}/${o.name}`).filter((x) => x !== path);
  if (stale.length) await store.remove(stale);
  await audit(staff.profileId, "team.logo", "team", teamId);
  return ok({ url }, { status: 201 });
});

export const DELETE = route(async (req: Request) => {
  await requireStaff();
  const { team } = await body(req, z.object({ team: z.string().uuid() }));
  const store = db().storage.from("team-logos");
  const { data: old } = await store.list(team);
  if (old?.length) await store.remove(old.map((o) => `${team}/${o.name}`));
  await db().from("teams").update({ crest_url: null }).eq("id", team);
  return ok();
});
