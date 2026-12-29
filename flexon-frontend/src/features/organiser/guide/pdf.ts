/**
 * Production: reading a PDF for IV-AI on the device, with PDF.js served by FLEXON itself (`/vendor/pdf`, loaded only
 * when a PDF is chosen). Each page gives its text; a page with little or none (a designed or scanned handbook) is
 * drawn and read as a picture (`ocr.ts`), and goes along as a picture only when hardly any words were read. A 10 MB handbook
 * becomes a few hundred kilobytes, and the file itself never leaves the device.
 */
import { GUIDE_PAGES_MAX, GUIDE_PAGES_MAX_CHARS } from '@/contract';
import { READ_OFF_PICTURES } from '@/copy/iv-ai';

import { startReading } from './ocr';

type TextItem = { str?: string; hasEOL?: boolean };
type Viewport = { width: number; height: number };
type Page = {
  getTextContent: () => Promise<{ items: TextItem[] }>;
  getViewport: (o: { scale: number }) => Viewport;
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: Viewport; background: string }) => { promise: Promise<void> };
  cleanup: () => void;
};
type Doc = { numPages: number; getPage: (n: number) => Promise<Page>; destroy: () => Promise<void> };
type PdfJs = { getDocument: (o: { data: Uint8Array; isEvalSupported: boolean }) => { promise: Promise<Doc> } };
type WithPdf = Window & { __flexonPdf?: PdfJs };

/** Pages read as text at most, and how many characters of a page make it a text page. */
const PAGES_READ = 60;
const TEXT_PAGE = 220;
const TEXT_MAX = 78_000;
/** With this many characters read, the pages go as words alone. */
const READ_WELL = 1_500;
/** Told to IV-AI with words read off pictures, so it does not take a misread sign for a number. */
const FROM_PICTURES = `${READ_OFF_PICTURES}: a rupee sign may appear as %, 2, 3 or X before an amount, letters may be wrong, and table columns may run together. Use what is clear, leave out what is not, and list the amounts to check.)`;
/** A drawn page is rendered this wide to be read, and this wide in the picture sent with it. */
const READ_WIDTH = 1500;
const CELL_WIDTH = 800;
/** Pages to a picture (2 x 2): models take a few pictures, not twenty. */
const PER_SHEET = 4;
const QUALITIES = [0.62, 0.5, 0.4, 0.3];

let loading: Promise<PdfJs> | null = null;
function pdfJs(): Promise<PdfJs> {
  loading ??= new Promise<PdfJs>((resolve, reject) => {
    const ready = () => {
      const lib = (window as WithPdf).__flexonPdf;
      if (lib) resolve(lib);
      else fail();
    };
    const fail = () => {
      loading = null;
      reject(new Error('The PDF reader did not load'));
    };
    if ((window as WithPdf).__flexonPdf) return ready();
    window.addEventListener('flexon-pdf-ready', ready, { once: true });
    const script = document.createElement('script');
    script.type = 'module';
    script.src = '/vendor/pdf/loader.mjs';
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

const lines = (items: TextItem[]) =>
  items
    .map((i) => `${i.str ?? ''}${i.hasEOL ? '\n' : ''}`)
    .join('')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

type Drawing = { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D };
function canvasOf(width: number, height: number): Drawing | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const context = canvas.getContext('2d');
  return context ? { canvas, context } : null;
}
/** Frees a bitmap at once: a phone reading twenty pages must not hold twenty of them. */
function free(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

/** A page drawn at the reading width. */
async function draw(page: Page): Promise<Drawing | null> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: READ_WIDTH / base.width });
  const made = canvasOf(viewport.width, viewport.height);
  if (!made) return null;
  await page.render({ canvasContext: made.context, viewport, background: '#ffffff' }).promise;
  return made;
}

/** Page pictures laid two by two, as one JPEG of at most `budget` characters; null when it cannot be that small. */
function sheetOf(cells: readonly HTMLCanvasElement[], budget: number): string | null {
  const height = Math.max(...cells.map((c) => c.height));
  const sheet = canvasOf(CELL_WIDTH * Math.min(2, cells.length), height * Math.ceil(cells.length / 2));
  if (!sheet) return null;
  sheet.context.fillStyle = '#ffffff';
  sheet.context.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
  cells.forEach((cell, i) => sheet.context.drawImage(cell, (i % 2) * CELL_WIDTH, Math.floor(i / 2) * height));
  const url = QUALITIES.map((q) => () => sheet.canvas.toDataURL('image/jpeg', q)).reduce<string | null>((found, make) => found ?? (((made) => (made.length <= budget ? made : null))(make())), null);
  free(sheet.canvas);
  return url;
}

/** `pages`: pictures of the drawn pages, four to a picture; `drawn`: how many pages that is. */
export type PdfReading = { text: string; pages: string[]; drawn: number; pageCount: number; read: number };

/** The text and page pictures of a PDF. `onPage` reports progress. Throws `locked` for a password-protected file. */
export async function readPdf(bytes: Uint8Array, onPage?: (page: number, of: number) => void): Promise<PdfReading> {
  const lib = await pdfJs();
  let doc: Doc;
  try {
    doc = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise;
  } catch (e) {
    throw new Error((e as { name?: string }).name === 'PasswordException' ? 'locked' : 'unreadable');
  }
  try {
    const last = Math.min(doc.numPages, PAGES_READ);
    const texts: string[] = [];
    for (let n = 1; n <= last; n += 1) {
      onPage?.(n, last);
      const page = await doc.getPage(n);
      texts.push(lines((await page.getTextContent()).items));
      page.cleanup();
    }
    // A handbook drawn as pictures often keeps a stray button or table in text: judged by the whole, then by the page.
    const mostlyPictures = texts.reduce((sum, t) => sum + t.length, 0) / Math.max(1, last) < TEXT_PAGE;
    const wanted = texts.flatMap((t, i) => (mostlyPictures || t.length < TEXT_PAGE ? [i + 1] : [])).slice(0, GUIDE_PAGES_MAX);
    const cells: HTMLCanvasElement[] = [];
    const reader = wanted.length > 0 ? await startReading().catch(() => null) : null;
    try {
      let done = 0;
      // Each page is drawn, then read by whichever reader is free while the next one is drawn.
      const jobs: Promise<void>[] = [];
      for (const n of wanted) {
        const page = await doc.getPage(n);
        const drawn = await draw(page);
        page.cleanup();
        if (!drawn) continue;
        const cell = canvasOf(CELL_WIDTH, (CELL_WIDTH * drawn.canvas.height) / drawn.canvas.width);
        if (cell) {
          cell.context.drawImage(drawn.canvas, 0, 0, cell.canvas.width, cell.canvas.height);
          cells.push(cell.canvas);
        }
        const job = (reader ? reader.read(drawn.canvas) : Promise.resolve(''))
          .catch(() => '')
          .then((read) => {
            free(drawn.canvas);
            // The words in the picture, with the few the file held as text.
            if (read.length > (texts[n - 1] ?? '').length) texts[n - 1] = read;
            done += 1;
            onPage?.(done, wanted.length);
          });
        jobs.push(job);
        // Two pages in hand at most, so the bitmaps waiting stay few.
        if (jobs.length >= 2) await jobs[jobs.length - 2];
      }
      await Promise.all(jobs);
    } finally {
      reader?.stop();
    }
    // Words read well need no pictures beside them: the question is smaller and answered faster.
    const readWell = texts.reduce((sum, t) => sum + t.length, 0) >= READ_WELL;
    const sheets = Array.from({ length: readWell ? 0 : Math.ceil(cells.length / PER_SHEET) }, (_, i) => cells.slice(i * PER_SHEET, (i + 1) * PER_SHEET));
    const budget = Math.floor((GUIDE_PAGES_MAX_CHARS - 10_000) / Math.max(1, sheets.length));
    const pages = sheets.flatMap((sheet) => sheetOf(sheet, Math.min(1_150_000, budget)) ?? []);
    cells.forEach(free);
    const body = texts
      .map((t, i) => (t ? `[Page ${i + 1}]\n${t}` : ''))
      .filter(Boolean)
      .join('\n\n')
      .slice(0, TEXT_MAX);
    const text = body && wanted.length > 0 ? `${FROM_PICTURES}\n\n${body}` : body;
    return { text, pages, drawn: cells.length, pageCount: doc.numPages, read: mostlyPictures ? Math.min(last, wanted.length) : last };
  } finally {
    void doc.destroy();
  }
}
