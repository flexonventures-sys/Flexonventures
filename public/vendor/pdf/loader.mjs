// PDF.js 4.10.38 (Apache-2.0, LICENSE.txt), served from this origin: the web app loads this file only when an
// organiser gives IV-AI a PDF (src/features/organiser/guide/pdf.ts).
import * as pdfjs from './pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf/pdf.worker.min.mjs';
window.__flexonPdf = pdfjs;
window.dispatchEvent(new Event('flexon-pdf-ready'));
