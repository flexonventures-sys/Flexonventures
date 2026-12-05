// Renders HANDOVER.md to docs/handover/handover.html and docs/handover/FLEXON-handover-prototype-1.pdf.
// Run from the flexon-frontend folder: node docs/handover/build-pdf.cjs
// Needs only Node and the Playwright package already in node_modules (its Chromium must be installed).
// The Markdown converter below is deliberately small: headings, paragraphs, lists (with task boxes and
// hard breaks), tables, images, links, inline code, bold, italic, fenced code and the cover markers.
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = __dirname;
const SRC = path.join(ROOT, 'HANDOVER.md');
const HTML_OUT = path.join(OUT_DIR, 'handover.html');
const PDF_OUT = path.join(OUT_DIR, 'FLEXON-handover-prototype-1.pdf');

// ---------- helpers ----------
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeHtml(s).replace(/"/g, '&quot;');

function slug(text) {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim()
    .replace(/ /g, '-');
}

// Paths in the Markdown are relative to the folder root; the HTML lives in docs/handover/.
function rebase(url) {
  if (/^(https?:|mailto:|tel:|#|data:)/.test(url)) return url;
  return path.relative(OUT_DIR, path.join(ROOT, url)).split(path.sep).join('/');
}

function pngSize(file) {
  try {
    const buf = fs.readFileSync(file);
    if (buf.toString('ascii', 1, 4) !== 'PNG') return null;
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  } catch {
    return null;
  }
}

function inline(text) {
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = escapeHtml(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${escapeAttr(rebase(u))}">${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${escapeHtml(codes[Number(i)])}</code>`);
  return s;
}

function imageRow(line) {
  const imgs = [...line.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)];
  const figs = imgs.map(([, alt, src]) => {
    const size = pngSize(path.join(ROOT, src));
    let cls = 'wide';
    if (size && size.h / size.w > 1.3) cls = 'phone';
    else if (size && size.w >= 1400) cls = 'desktop';
    return `<figure class="${cls}"><img src="${escapeAttr(rebase(src))}" alt="${escapeAttr(alt)}"><figcaption>${escapeHtml(alt)}</figcaption></figure>`;
  });
  return `<div class="shots">${figs.join('')}</div>`;
}

const isImageLine = (l) => /^\s*(!\[[^\]]*\]\([^)]+\)\s*)+$/.test(l);
const isTableSep = (l) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
const splitRow = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

// ---------- block parser ----------
function convert(md) {
  const lines = md.split('\n');
  const out = [];
  let i = 0;
  let para = [];
  const flushPara = () => {
    if (!para.length) return;
    const text = para.join('\n');
    out.push(`<p>${inline(text).replace(/ \\\n/g, '<br>\n').replace(/\\$/, '')}</p>`);
    para = [];
  };

  while (i < lines.length) {
    const line = lines[i];

    if (/^```/.test(line)) {
      flushPara();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${escapeHtml(buf.join('\n'))}</code></pre>`);
      continue;
    }
    const comment = line.match(/^<!--\s*([\w:-]+)?.*-->$/);
    if (comment) {
      flushPara();
      if (comment[1] === 'cover:start') out.push('<section class="cover"><div class="cover-ball"></div><img class="cover-logo" src="flexon-logo.jpg" alt="FLEXON Ventures"><div class="cover-inner">');
      if (comment[1] === 'cover:end') out.push('</div><div class="cover-foot">FLEXON · the sports ecosystem</div></section>');
      i++;
      continue;
    }
    if (/^\s*$/.test(line)) {
      flushPara();
      i++;
      continue;
    }
    if (/^---\s*$/.test(line)) {
      flushPara();
      i++;
      continue;
    }
    const h = line.match(/^(#{1,4}) (.*)$/);
    if (h) {
      flushPara();
      const level = h[1].length;
      const text = h[2];
      const cls = level === 1 && !out.join('').endsWith('<div class="cover-inner">') && /^(Part|Appendix)/.test(text) ? ' class="part"' : '';
      out.push(`<h${level} id="${slug(text)}"${cls}>${inline(text)}</h${level}>`);
      i++;
      continue;
    }
    if (isImageLine(line)) {
      flushPara();
      out.push(imageRow(line));
      i++;
      continue;
    }
    if (/^\|/.test(line) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      flushPara();
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(splitRow(lines[i++]));
      const cls = head[0] === 'Id' && head[1] === 'Feature' ? ' class="index"' : '';
      const status = (c) => {
        const m = c.match(/^(Verified|Built|Partial|Open)/);
        return m ? ` class="st st-${m[1].toLowerCase()}"` : '';
      };
      out.push(
        `<table${cls}><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>` +
          rows.map((r) => `<tr>${r.map((c) => `<td${cls ? status(c) : ''}>${inline(c)}</td>`).join('')}</tr>`).join('') +
          '</tbody></table>',
      );
      continue;
    }
    const li = line.match(/^(\s*)([-*]|\d+\.) (.*)$/);
    if (li) {
      flushPara();
      const ordered = /\d/.test(li[2]);
      const start = ordered ? parseInt(li[2], 10) : 1;
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*]|\d+\.) (.*)$/);
        if (m && m[1].length <= li[1].length + 1) {
          items.push({ depth: m[1].length > li[1].length ? 1 : 0, text: [m[3]] });
          i++;
        } else if (m && items.length) {
          items.push({ depth: 1, text: [m[3]] });
          i++;
        } else if (items.length && /^ {2,}\S/.test(lines[i])) {
          items[items.length - 1].text.push(lines[i].trim());
          i++;
        } else break;
      }
      const tag = ordered ? 'ol' : 'ul';
      let html = `<${tag}${ordered && start !== 1 ? ` start="${start}"` : ''}>`;
      let inSub = false;
      for (const it of items) {
        let t = it.text.join('\n');
        let box = '';
        const task = t.match(/^\[( |x)\] (.*)$/s);
        if (task) {
          box = `<span class="box">${task[1] === 'x' ? '&#9745;' : '&#9744;'}</span> `;
          t = task[2];
        }
        const body = box + inline(t).replace(/ \\\n/g, '<br>').replace(/\n/g, ' ');
        if (it.depth === 1 && !inSub) {
          html = html.replace(/<\/li>$/, '');
          html += '<ul>';
          inSub = true;
        } else if (it.depth === 0 && inSub) {
          html += '</ul></li>';
          inSub = false;
        }
        html += `<li${task ? ' class="task"' : ''}>${body}</li>`;
      }
      if (inSub) html += '</ul></li>';
      html += `</${tag}>`;
      out.push(html);
      continue;
    }
    para.push(line);
    i++;
  }
  flushPara();
  return out.join('\n');
}

// ---------- page ----------
const font = (file) => rebase(`node_modules/@expo-google-fonts/${file}`);
const css = `
@font-face { font-family: 'Instrument Sans'; font-weight: 400; src: url('${font('instrument-sans/400Regular/InstrumentSans_400Regular.ttf')}'); }
@font-face { font-family: 'Instrument Sans'; font-weight: 400; font-style: italic; src: url('${font('instrument-sans/400Regular_Italic/InstrumentSans_400Regular_Italic.ttf')}'); }
@font-face { font-family: 'Instrument Sans'; font-weight: 600; src: url('${font('instrument-sans/600SemiBold/InstrumentSans_600SemiBold.ttf')}'); }
@font-face { font-family: 'Instrument Sans'; font-weight: 700; src: url('${font('instrument-sans/700Bold/InstrumentSans_700Bold.ttf')}'); }
@font-face { font-family: 'Big Shoulders Display'; font-weight: 700; src: url('${font('big-shoulders-display/BigShouldersDisplay_700Bold.ttf')}'); }
@font-face { font-family: 'Big Shoulders Display'; font-weight: 900; src: url('${font('big-shoulders-display/BigShouldersDisplay_900Black.ttf')}'); }
:root { --court: #1F4FD1; --court-deep: #15389C; --ball: #DDF33B; --ink: #111111; --muted: #5A5C57; --line: #D6D8D1; --surface: #F3F4F0; --slab: #0F1011; }
@page { size: A4; margin: 16mm 15mm 18mm 15mm; }
@page :first { margin: 0; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; background: #FFFFFF; color: var(--ink); font-family: 'Instrument Sans', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 9.6pt; line-height: 1.45; font-variant-numeric: tabular-nums lining-nums; }
h1, h2, h3, h4 { color: var(--court); line-height: 1.15; break-after: avoid; }
h1 { font-family: 'Big Shoulders Display', 'Arial Narrow', sans-serif; font-weight: 900; font-size: 30pt; text-transform: uppercase; letter-spacing: 0.01em; margin: 0 0 6mm; padding-bottom: 3mm; border-bottom: 1.2mm solid var(--ball); }
h1.part { break-before: page; }
h2 { font-family: 'Big Shoulders Display', 'Arial Narrow', sans-serif; font-weight: 700; font-size: 18pt; margin: 8mm 0 3mm; text-transform: uppercase; }
h3 { font-size: 11.5pt; font-weight: 700; margin: 6mm 0 2mm; }
h4 { font-size: 10pt; margin: 4mm 0 1.5mm; }
p { margin: 0 0 2.6mm; }
a { color: var(--court); text-decoration: none; }
code { font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 8.3pt; background: var(--surface); padding: 0 0.8mm; border-radius: 1mm; overflow-wrap: anywhere; }
pre { background: var(--slab); color: #F1F2ED; padding: 3mm 4mm; border-radius: 1.5mm; font-size: 8pt; white-space: pre-wrap; break-inside: avoid; border-left: 1.2mm solid var(--ball); }
pre code { background: none; color: inherit; padding: 0; font-size: 8pt; }
ul, ol { margin: 0 0 2.6mm; padding-left: 5.5mm; }
li { margin: 0 0 1.2mm; }
li.task { list-style: none; margin-left: -5mm; }
.box { color: var(--court); font-size: 11pt; }
strong { font-weight: 700; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; font-size: 8.4pt; break-inside: auto; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { background: var(--court); color: #FFFFFF; font-weight: 600; text-align: left; padding: 1.4mm 2mm; }
td { border-bottom: 0.25mm solid var(--line); padding: 1.3mm 2mm; vertical-align: top; }
tbody tr:nth-child(even) td { background: #F8F9F6; }
table.index { font-size: 7.3pt; }
table.index td { padding: 0.7mm 1.6mm; }
td.st { font-weight: 600; white-space: nowrap; }
td.st-verified { color: #15724A; }
td.st-partial { color: #A05600; }
td.st-open { color: #D30005; }
td.st-built { color: var(--court); }
.shots { display: flex; flex-wrap: wrap; gap: 5mm; align-items: flex-start; margin: 2mm 0 5mm; break-inside: avoid; }
figure { margin: 0; break-inside: avoid; }
figure img { display: block; width: 100%; border: 0.3mm solid var(--line); border-radius: 1.2mm; }
figure.phone { width: 44mm; }
figure.desktop { width: 80mm; }
figure.wide { width: 84mm; }
figcaption { font-size: 7.4pt; color: var(--muted); margin-top: 1.2mm; }
/* cover */
.cover { position: relative; height: 297mm; width: 210mm; background: var(--court); color: #FFFFFF; padding: 46mm 22mm 20mm; overflow: hidden; break-after: page; }
.cover h1 { color: #FFFFFF; font-size: 50pt; line-height: 0.95; border: none; padding: 0; margin: 0 0 8mm; max-width: 150mm; }
.cover p { font-size: 11pt; max-width: 150mm; color: #E8ECFA; }
.cover p strong { color: #FFFFFF; }
.cover p:first-of-type { font-size: 15pt; color: var(--ball); margin-bottom: 2mm; }
.cover ol { font-size: 11pt; max-width: 150mm; color: #E8ECFA; }
.cover code { background: rgba(255,255,255,0.14); color: #FFFFFF; }
.cover a { color: var(--ball); }
.cover-ball { position: absolute; right: -28mm; top: -26mm; width: 92mm; height: 92mm; border-radius: 50%; background: var(--ball); opacity: 0.95;
  background-image: radial-gradient(circle at 30% 35%, rgba(17,17,17,0.18) 0 2.4mm, transparent 2.6mm), radial-gradient(circle at 55% 62%, rgba(17,17,17,0.18) 0 2.4mm, transparent 2.6mm), radial-gradient(circle at 40% 80%, rgba(17,17,17,0.18) 0 2.4mm, transparent 2.6mm), radial-gradient(circle at 70% 40%, rgba(17,17,17,0.18) 0 2.4mm, transparent 2.6mm); }
.cover-inner { position: relative; }
.cover-logo { position: absolute; left: 22mm; top: 12mm; width: 26mm; height: 26mm; border-radius: 3mm; }
.cover-foot { position: absolute; left: 22mm; bottom: 16mm; font-family: 'Big Shoulders Display', sans-serif; font-weight: 700; font-size: 13pt; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ball); }
`;

async function main() {
  const md = fs.readFileSync(SRC, 'utf8');
  const body = convert(md);
  const html = `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FLEXON handover</title>
<style>${css}</style>
</head>
<body>
${body}
</body>
</html>
`;
  fs.writeFileSync(HTML_OUT, html);

  const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const page = await browser.newPage();
    await page.goto('file://' + HTML_OUT, { waitUntil: 'load' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
    });
    const broken = await page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')));
    if (broken.length) console.warn('Images that did not load:', broken);
    await page.pdf({
      path: PDF_OUT,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="width:100%;font-family:Arial,sans-serif;font-size:7.5px;color:#5A5C57;padding:0 15mm;display:flex;justify-content:space-between;">' +
        '<span>FLEXON web app · handover · prototype 1</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>',
    });
    console.log('Wrote', path.relative(ROOT, HTML_OUT), 'and', path.relative(ROOT, PDF_OUT));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
