// POST multipart { cover } (staff) → tournament cover photo in the public tournament-covers bucket.
// DELETE removes it, and the tiles and header go back to the court art.
import { HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
type Ctx = { params: Promise<{ code: string }> };

async function tournament(code: string) {
  const { data } = await db().from("tournaments").select("id, code").eq("code", code).maybeSingle();
  if (!data) throw new HttpError(404, "Tournament not found");
  return data;
}

export const POST = route(async (req: Request, ctx: Ctx) => {
  const staff = await requireStaff();
  const t = await tournament((await ctx.params).code);
  const form = await req.formData().catch(() => { throw new HttpError(400, "Expected a photo upload"); });
  const file = form.get("cover");
  if (!(file instanceof File) || !file.size) throw new HttpError(400, "Choose a photo");
  const ext = TYPES[file.type];
  if (!ext) throw new HttpError(400, "Use a JPG, PNG or WebP photo");
  if (file.size > 8 * 1024 * 1024) throw new HttpError(400, "Photo must be under 8 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sig = (n: number[]) => n.every((b, k) => bytes[k] === b);
  const real = sig([0xff, 0xd8, 0xff]) ? "jpg" : sig([0x89, 0x50, 0x4e, 0x47]) ? "png" : sig([0x52, 0x49, 0x46, 0x46]) && bytes[8] === 0x57 ? "webp" : null;
  if (real !== ext) throw new HttpError(400, "That file is not a valid image");
  const store = db().storage.from("tournament-covers");
  const path = `${t.id}/${Date.now()}.${ext}`;
  const { error } = await store.upload(path, bytes, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw new HttpError(500, "Upload failed: " + error.message);
  const url = store.getPublicUrl(path).data.publicUrl;
  await db().from("tournaments").update({ cover_url: url }).eq("id", t.id);
  const { data: old } = await store.list(t.id);
  const stale = (old ?? []).map((o) => `${t.id}/${o.name}`).filter((x) => x !== path);
  if (stale.length) await store.remove(stale);
  await audit(staff.profileId, "tournament.cover", "tournament", t.code);
  return ok({ url }, { status: 201 });
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const staff = await requireStaff();
  const t = await tournament((await ctx.params).code);
  const store = db().storage.from("tournament-covers");
  const { data: old } = await store.list(t.id);
  if (old?.length) await store.remove(old.map((o) => `${t.id}/${o.name}`));
  await db().from("tournaments").update({ cover_url: null }).eq("id", t.id);
  await audit(staff.profileId, "tournament.cover.remove", "tournament", t.code);
  return ok();
});
