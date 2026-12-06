/**
 * Production: an organiser's promo video goes from the browser straight to FLEXON's file storage. The backend
 * answers a one-time signed upload URL and the `/media/...` path the tournament keeps (`promoVideo`). The mock has
 * no file storage, so there it answers `unavailable`.
 */
import type { PromoVideo } from '../contract';

export const PROMO_VIDEO_MIMES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
export const PROMO_VIDEO_MAX_BYTES = 200 * 1024 * 1024;

export type PromoVideoUpload =
  | { ok: true; video: PromoVideo }
  | { ok: false; code: 'unsupported_type' | 'too_large' | 'unavailable' | 'network' };

export async function uploadPromoVideo(file: File): Promise<PromoVideoUpload> {
  const mime = (PROMO_VIDEO_MIMES as readonly string[]).includes(file.type) ? (file.type as PromoVideo['mime']) : null;
  if (!mime) return { ok: false, code: 'unsupported_type' };
  if (file.size > PROMO_VIDEO_MAX_BYTES) return { ok: false, code: 'too_large' };
  if (process.env.EXPO_PUBLIC_API_ADAPTER !== 'live') return { ok: false, code: 'unavailable' };
  try {
    const start = await fetch('/api/v1/media/video', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mime, bytes: file.size }),
    });
    const answer = (await start.json().catch(() => null)) as
      | { ok: true; data: { uploadUrl: string; url: string } }
      | { ok: false; error: { code: string } }
      | null;
    if (!answer || !answer.ok) {
      const code = answer?.error.code;
      return { ok: false, code: code === 'unsupported_type' || code === 'too_large' ? code : 'network' };
    }
    const put = await fetch(answer.data.uploadUrl, {
      method: 'PUT',
      headers: { 'content-type': mime, 'x-upsert': 'false' },
      body: file,
    });
    if (!put.ok) return { ok: false, code: 'network' };
    return { ok: true, video: { url: answer.data.url, mime, bytes: file.size } };
  } catch {
    return { ok: false, code: 'network' };
  }
}
