/**
 * The browser pieces of the tournament views: choosing files, reading a photo's size, the clipboard, the
 * share sheet and downloads. Each one fails quietly (answers false or null) where the browser cannot do it.
 */
import { Platform } from 'react-native';

import { qrModules } from '@/ui';

const isWeb = () => Platform.OS === 'web' && typeof document !== 'undefined';

/** Opens the browser's file chooser for images; resolves with the files chosen (none when cancelled). */
export function pickFiles(multiple: boolean, accept = 'image/jpeg,image/png,image/webp'): Promise<File[]> {
  if (!isWeb()) return Promise.resolve([]);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.style.display = 'none';
    input.addEventListener('change', () => {
      resolve(Array.from(input.files ?? []));
      input.remove();
    });
    input.addEventListener('cancel', () => {
      resolve([]);
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  });
}

/** The pixel size of a photo, or null when the browser cannot read it. */
export async function imageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  if (!isWeb() || typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

/** The web app's own origin, for links people send on. */
export const origin = () => (isWeb() ? window.location.origin : '');

export async function copyText(text: string): Promise<boolean> {
  if (!isWeb() || !navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

type ShareNavigator = Navigator & { share?: (data: ShareData) => Promise<void> };

/** The system share sheet with the message; where there is none, the message is copied. */
export async function shareText(
  title: string,
  text: string,
): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (!isWeb()) return 'failed';
  const nav = navigator as ShareNavigator;
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ title, text });
      return 'shared';
    } catch (error) {
      return error instanceof Error && error.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

/** Saves a file through the browser's download. */
export function download(blob: Blob, fileName: string): boolean {
  if (!isWeb()) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** The QR code of `value` as a PNG: 12 px a module, a four-module quiet zone, black on white. */
export async function qrPng(value: string, dark: string, light: string): Promise<Blob | null> {
  if (!isWeb()) return null;
  const { size, dark: isDark } = qrModules(value);
  const scale = 12;
  const edge = (size + 8) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = edge;
  canvas.height = edge;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, edge, edge);
  ctx.fillStyle = dark;
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1)
      if (isDark(x, y)) ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
