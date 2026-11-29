// POST /api/profile/photo  multipart form, field "photo": JPEG/PNG/WebP up to 2 MB → public avatar URL
import { HttpError, ok, rateLimit, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { requireUser } from "@/lib/session";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX = 2 * 1024 * 1024;

export const POST = route(async (req: Request) => {
  const me = await requireUser();
  rateLimit("photo:" + me.profileId, 20, 60 * 60_000);
  const form = await req.formData().catch(() => { throw new HttpError(400, "Expected a photo upload"); });
  const file = form.get("photo");
  if (!(file instanceof File) || !file.size) throw new HttpError(400, "Choose a photo");
  const ext = TYPES[file.type];
  if (!ext) throw new HttpError(400, "Use a JPG, PNG or WebP photo");
  if (file.size > MAX) throw new HttpError(400, "Photo must be under 2 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Check the real file signature, not just the declared type
  const sig = (n: number[]) => n.every((b, k) => bytes[k] === b);
  const real = sig([0xff, 0xd8, 0xff]) ? "jpg" : sig([0x89, 0x50, 0x4e, 0x47]) ? "png" : sig([0x52, 0x49, 0x46, 0x46]) && bytes[8] === 0x57 ? "webp" : null;
  if (real !== ext) throw new HttpError(400, "That file is not a valid image");

  const path = `${me.profileId}/${Date.now()}.${ext}`;
  const store = db().storage.from("avatars");
  const { error } = await store.upload(path, bytes, { contentType: file.type, upsert: false, cacheControl: "31536000" });
  if (error) throw new HttpError(500, "Upload failed: " + error.message);
  const url = store.getPublicUrl(path).data.publicUrl;
  await Promise.all([
    db().from("profiles").update({ photo_url: url }).eq("id", me.profileId),
    db().from("players").update({ photo_url: url }).eq("profile_id", me.profileId),
  ]);
  // Remove older photos for this person
  const { data: old } = await store.list(me.profileId);
  const stale = (old ?? []).map((o) => `${me.profileId}/${o.name}`).filter((p) => p !== path);
  if (stale.length) await store.remove(stale);
  return ok({ url }, { status: 201 });
});
