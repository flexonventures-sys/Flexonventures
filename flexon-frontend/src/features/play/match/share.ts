/**
 * Share cards made on the device (NEW-026): a square image drawn on a canvas, sent through the system share
 * sheet with the link. Where the browser has no share sheet, the link is copied instead. Web only; on native
 * the share sheet gets the text and the link.
 */
import { Platform, Share } from 'react-native';

export type ShareCard = {
  /** Small line on top: the tournament. */
  kicker: string;
  /** Big lines: names, or "I'm in". */
  lines: readonly string[];
  /** The score or the category, in ball yellow. */
  highlight: string;
  footer: string;
};
export type SharePayload = { title: string; text: string; url: string; card?: ShareCard; fileName?: string };
export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export type CardColours = { bg: string; ink: string; accent: string; muted: string };
export type CardFonts = { display: string; text: string };

type ShareNavigator = Navigator & { share?: (data: ShareData) => Promise<void>; canShare?: (data: ShareData) => boolean };

const nav = (): ShareNavigator | null => (Platform.OS === 'web' && typeof navigator !== 'undefined' ? (navigator as ShareNavigator) : null);

/** True when the system share sheet is there; otherwise the control offers "Copy link". */
export function canShareNatively(): boolean {
  if (Platform.OS !== 'web') return true;
  return typeof nav()?.share === 'function';
}

/** Draws the card on a 1080 px square canvas and answers a PNG file, or null where there is no canvas. */
export async function drawCard(card: ShareCard, colours: CardColours, fonts: CardFonts, fileName: string): Promise<File | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = colours.bg;
  ctx.fillRect(0, 0, size, size);
  // The court: two lines like the hero's, static.
  ctx.strokeStyle = colours.muted;
  ctx.lineWidth = 6;
  ctx.strokeRect(72, 640, size - 144, 340);
  ctx.beginPath();
  ctx.moveTo(size / 2, 640);
  ctx.lineTo(size / 2, 980);
  ctx.stroke();

  ctx.fillStyle = colours.ink;
  ctx.font = `48px ${fonts.text}`;
  ctx.fillText(card.kicker, 72, 132, size - 144);
  ctx.font = `120px ${fonts.display}`;
  card.lines.slice(0, 3).forEach((line, i) => ctx.fillText(line, 72, 280 + i * 124, size - 144));
  ctx.fillStyle = colours.accent;
  ctx.font = `150px ${fonts.display}`;
  ctx.fillText(card.highlight, 72, 280 + Math.min(card.lines.length, 3) * 124 + 40, size - 144);
  ctx.fillStyle = colours.ink;
  ctx.font = `44px ${fonts.text}`;
  ctx.fillText(card.footer, 72, size - 40, size - 144);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ? new File([blob], fileName, { type: 'image/png' }) : null;
}

/** Shares through the system sheet (with the card where files can be shared), or copies the link. */
export async function share(payload: SharePayload, colours: CardColours, fonts: CardFonts): Promise<ShareOutcome> {
  if (Platform.OS !== 'web') {
    try {
      await Share.share({ title: payload.title, message: `${payload.text} ${payload.url}` });
      return 'shared';
    } catch {
      return 'failed';
    }
  }
  const n = nav();
  if (n && typeof n.share === 'function') {
    const data: ShareData = { title: payload.title, text: payload.text, url: payload.url };
    if (payload.card && typeof n.canShare === 'function') {
      const file = await drawCard(payload.card, colours, fonts, payload.fileName ?? 'flexon.png').catch(() => null);
      if (file && n.canShare({ files: [file] })) data.files = [file];
    }
    try {
      await n.share(data);
      return 'shared';
    } catch (error) {
      return error instanceof Error && error.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  }
  try {
    await n?.clipboard.writeText(payload.url);
    return n?.clipboard ? 'copied' : 'failed';
  } catch {
    return 'failed';
  }
}
