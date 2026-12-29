/**
 * Production: the words in a picture of a page, read on the device with Tesseract served by FLEXON itself
 * (`/vendor/ocr`, about 7 MB, loaded only for a handbook whose pages are drawn). Two readers work side by side.
 */
type Worker = { recognize: (image: HTMLCanvasElement) => Promise<{ data: { text: string } }>; terminate: () => Promise<unknown> };
type Tesseract = { createWorker: (lang: string, oem: number, options: Record<string, unknown>) => Promise<Worker> };
type WithTesseract = Window & { Tesseract?: Tesseract };

let loading: Promise<Tesseract> | null = null;
function library(): Promise<Tesseract> {
  loading ??= new Promise<Tesseract>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      loading = null;
      reject(new Error('The picture reader did not load'));
    };
    script.src = '/vendor/ocr/tesseract.min.js';
    script.onload = () => {
      const lib = (window as WithTesseract).Tesseract;
      if (lib) resolve(lib);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

/** Longest wait for a reader to start and for one page: past it the page counts as not read, and nothing hangs. */
const START_MS = 45_000;
const PAGE_MS = 40_000;
function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The picture reader took too long')), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export type Reader = { read: (image: HTMLCanvasElement) => Promise<string>; stop: () => void };

/** Starts the readers; `stop` ends them and frees their memory. */
export async function startReading(): Promise<Reader> {
  const lib = await library();
  const make = () => lib.createWorker('eng', 1, { workerPath: '/vendor/ocr/worker.min.js', corePath: '/vendor/ocr/tesseract-core-simd-lstm.wasm.js', langPath: '/vendor/ocr', workerBlobURL: false, logger: () => undefined, errorHandler: () => undefined });
  // A small phone keeps to one: each holds the whole language.
  const count = (navigator.hardwareConcurrency ?? 4) >= 4 ? 2 : 1;
  const workers = await within(Promise.all(Array.from({ length: count }, make)), START_MS);
  let next = 0;
  return {
    read: async (image) => {
      const worker = workers[next % workers.length] as Worker;
      next += 1;
      const { data } = await within(worker.recognize(image), PAGE_MS);
      return data.text.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    },
    stop: () => {
      for (const worker of workers) void worker.terminate();
    },
  };
}
