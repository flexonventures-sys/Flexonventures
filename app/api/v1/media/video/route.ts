// POST /api/v1/media/video { mime, bytes } -> { uploadUrl, url }
// An organiser's promo video goes straight from the browser to FLEXON's file storage (too big to pass through a
// function): this answers a one-time signed upload URL and the /media path the tournament will keep.
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { MEDIA_BUCKET, sessionFor } from "@/lib/fx/store";
import { clientIp, rateLimit } from "@/lib/http";

export const dynamic = "force-dynamic";

const EXT: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
const MAX = 200 * 1024 * 1024;

export async function POST(req: Request) {
  try { rateLimit(`fx-video:${clientIp(req)}`, 20, 60_000); } catch { return NextResponse.json({ ok: false, error: { code: "rate_limited", message: "Too many uploads: wait a moment" } }, { status: 429 }); }
  const cookie = req.headers.get("cookie") ?? "";
  const key = cookie.split(/;\s*/).find((c) => c.startsWith("fx_session="))?.slice("fx_session=".length) || null;
  const session = await sessionFor(key);
  if (session?.role !== "organiser") return NextResponse.json({ ok: false, error: { code: "forbidden", message: "Only an organiser adds a promo video" } }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { mime?: unknown; bytes?: unknown } | null;
  const mime = typeof body?.mime === "string" ? body.mime : "";
  const bytes = typeof body?.bytes === "number" ? body.bytes : 0;
  if (!EXT[mime]) return NextResponse.json({ ok: false, error: { code: "unsupported_type", message: "Use an MP4, WebM or MOV video" } }, { status: 400 });
  if (!(bytes > 0 && bytes <= MAX)) return NextResponse.json({ ok: false, error: { code: "too_large", message: "A promo video is at most 200 MB" } }, { status: 400 });
  const file = `promo-${randomUUID()}.${EXT[mime]}`;
  const { data, error } = await db().storage.from(MEDIA_BUCKET).createSignedUploadUrl(file);
  if (error || !data) {
    console.error("video upload url:", error?.message);
    return NextResponse.json({ ok: false, error: { code: "internal", message: "The server could not start the upload" } }, { status: 500 });
  }
  return NextResponse.json({ ok: true, data: { uploadUrl: data.signedUrl, url: `/media/${file}` } }, { headers: { "cache-control": "no-store" } });
}
