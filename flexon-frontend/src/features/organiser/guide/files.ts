/**
 * Production: reading a format file for IV-AI on the device, up to 10 MB. Word (.docx) and text files become text
 * here (a .docx is a zip: its word/document.xml is inflated with the browser's DecompressionStream); a PDF becomes
 * its text and pictures of its drawn pages (`pdf.ts`). Nothing leaves the device until the organiser sends the
 * message, and then only what was read from the file.
 */
import { GUIDE_FILE_MAX_BYTES, type GuideAttachment } from '@/contract';

import { readPdf } from './pdf';

export const MAX_BYTES = GUIDE_FILE_MAX_BYTES;
/** A PDF this small can still be sent whole when this device cannot read it. */
const SEND_WHOLE = 3 * 1024 * 1024;
const TEXT_MAX = 78_000;

/** `pages`: how many the PDF has; `read`: how many are sent; `pictures`: how many of them as pictures. */
export type FileFacts = { pages: number; read: number; pictures: number };
/** A file that was read, ready to go with the next message. */
export type Picked = { attachment: GuideAttachment; facts: FileFacts };
export type ReadResult = ({ ok: true } & Picked) | { ok: false; reason: 'tooBig' | 'type' | 'unreadable' | 'locked' };
const NO_PAGES: FileFacts = { pages: 0, read: 0, pictures: 0 };

const kindOf = (file: { name: string; type: string }): 'pdf' | 'docx' | 'text' | null => {
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.docx')) return 'docx';
  if (file.type.startsWith('text/') || /\.(txt|md|csv)$/.test(name)) return 'text';
  return null;
};

/** The base64 of bytes, in chunks so a large file does not overflow the call stack. */
export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const u16 = (b: Uint8Array, at: number) => (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
const u32 = (b: Uint8Array, at: number) => (u16(b, at) | (u16(b, at + 2) << 16)) >>> 0;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** One file of a zip by name, or null. */
export async function unzipEntry(zip: Uint8Array, wanted: string): Promise<Uint8Array | null> {
  // The end-of-central-directory record is in the last 64 KB.
  let end = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65_557); i -= 1) {
    if (u32(zip, i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) return null;
  const count = u16(zip, end + 10);
  let at = u32(zip, end + 16);
  const decoder = new TextDecoder();
  for (let n = 0; n < count && at + 46 <= zip.length; n += 1) {
    if (u32(zip, at) !== 0x02014b50) return null;
    const method = u16(zip, at + 10);
    const size = u32(zip, at + 20);
    const nameLength = u16(zip, at + 28);
    const extra = u16(zip, at + 30);
    const comment = u16(zip, at + 32);
    const local = u32(zip, at + 42);
    const name = decoder.decode(zip.subarray(at + 46, at + 46 + nameLength));
    if (name === wanted) {
      const start = local + 30 + u16(zip, local + 26) + u16(zip, local + 28);
      const data = zip.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return inflate(data);
      return null;
    }
    at += 46 + nameLength + extra + comment;
  }
  return null;
}

/** The text of a Word document's XML: paragraphs on their own lines, tabs kept, tags and entities gone. */
export function docxText(xml: string): string {
  return xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** A chosen file as an IV-AI attachment. */
export async function readFormatFile(file: File, onPage?: (page: number, of: number) => void): Promise<ReadResult> {
  const kind = kindOf(file);
  if (!kind) return { ok: false, reason: 'type' };
  if (file.size > MAX_BYTES) return { ok: false, reason: 'tooBig' };
  const name = file.name.slice(0, 160);
  try {
    if (kind === 'text') {
      const text = (await file.text()).slice(0, TEXT_MAX);
      return text.trim() ? { ok: true, attachment: { name, kind: 'text', text }, facts: NO_PAGES } : { ok: false, reason: 'unreadable' };
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (kind === 'pdf') {
      try {
        // PDF.js takes the bytes over: a copy stays for the fallback.
        const r = await readPdf(bytes.slice(), onPage);
        if (!r.text && r.pages.length === 0) return { ok: false, reason: 'unreadable' };
        return { ok: true, attachment: { name, kind: 'pdf', ...(r.text ? { text: r.text } : {}), ...(r.pages.length ? { pages: r.pages } : {}) }, facts: { pages: r.pageCount, read: r.read, pictures: r.drawn } };
      } catch (e) {
        if ((e as Error).message === 'locked') return { ok: false, reason: 'locked' };
        if (file.size > SEND_WHOLE) return { ok: false, reason: 'unreadable' };
        return { ok: true, attachment: { name, kind: 'pdf', data: toBase64(bytes) }, facts: NO_PAGES };
      }
    }
    const xml = await unzipEntry(bytes, 'word/document.xml');
    const text = xml ? docxText(new TextDecoder().decode(xml)).slice(0, TEXT_MAX) : '';
    return text ? { ok: true, attachment: { name, kind: 'text', text }, facts: NO_PAGES } : { ok: false, reason: 'unreadable' };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
