// A small, dependency-free PDF writer for SUBSCOPE reports: A4 pages with a
// title block, an optional bar chart and a paginated table. It uses the PDF
// standard Helvetica fonts (no embedding), so text is limited to the Western
// (WinAnsi) character set; other symbols are written out as currency codes.

const W = 595.28, H = 841.89, M = 40;

// Helvetica advance widths (1/1000 em) for ASCII 32–126.
const HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];

// Unicode → WinAnsi byte for the non-ASCII characters we can print.
const WIN = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };
const SWAP = { '₹': 'Rs ', '₩': 'KRW ', '₺': 'TRY ', '₽': 'RUB ', '₦': 'NGN ', '₱': 'PHP ', '₫': 'VND ', '₪': 'ILS ', '฿': 'THB ', '₴': 'UAH ', '₸': 'KZT ', '₵': 'GHS ', '₲': 'PYG ', '≈': '~', '→': '->', '←': '<-', '−': '-', '×': 'x', '✓': 'v', '↗': '' };

/** Convert any string to WinAnsi-encodable text (one char per byte). */
export function toWinAnsi(str) {
  let out = '';
  for (const ch of String(str ?? '').normalize('NFC')) {
    if (ch === ' ' || ch === ' ' || ch === ' ') { out += ' '; continue; }
    if (SWAP[ch] != null) { out += SWAP[ch]; continue; }
    const cp = ch.codePointAt(0);
    if (cp >= 32 && cp <= 126) out += ch;
    else if (cp >= 0xa0 && cp <= 0xff) out += ch;
    else if (WIN[ch]) out += String.fromCharCode(WIN[ch]);
    else if (cp === 10) out += ' ';
    else {
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      out += base && base.codePointAt(0) < 127 ? base : '?';
    }
  }
  return out.replace(/ {2,}/g, ' ');
}

export function textWidth(s, size, bold = false) {
  let w = 0;
  for (const ch of s) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? HELV[c - 32] : 556; }
  return (w * size * (bold ? 1.06 : 1)) / 1000;
}

function fit(s, size, max, bold) {
  if (textWidth(s, size, bold) <= max) return s;
  while (s.length > 1 && textWidth(s + '...', size, bold) > max) s = s.slice(0, -1);
  return s + '...';
}

const pdfStr = (s) => '(' + s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)') + ')';
const n = (x) => (Math.round(x * 100) / 100).toString();

/**
 * Build a report PDF.
 * @param {{title:string, meta:string[], header:string[], rows:string[][], total?:{label:string,value:string},
 *          chart?:{label:string,value:number}[], notes?:string[]}} r  All strings are plain text.
 * @returns {Uint8Array}
 */
export function buildReportPDF(r) {
  const pages = [];
  let ops = [];
  let y = H - M;
  const text = (x, yy, s, size = 9, bold = false, color = '0 0 0') => ops.push(`${color} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${n(x)} ${n(yy)} Td ${pdfStr(s)} Tj ET`);
  const rightText = (xr, yy, s, size, bold, color) => text(xr - textWidth(s, size, bold), yy, s, size, bold, color);
  const line = (x1, y1, x2, y2, gray = 0.8, wdt = 0.5) => ops.push(`${gray} G ${wdt} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
  const newPage = () => { pages.push(ops); ops = []; y = H - M; };

  const header = r.header.map(toWinAnsi);
  const rows = r.rows.map((row) => row.map(toWinAnsi));
  const title = toWinAnsi(r.title);

  // Title block
  text(M, y - 16, fit(title, 16, W - 2 * M, true), 16, true, '0.1 0.12 0.25');
  y -= 30;
  for (const m of r.meta || []) { text(M, y - 9, fit(toWinAnsi(m), 9, W - 2 * M), 9, false, '0.35 0.35 0.4'); y -= 13; }
  if (r.total) {
    y -= 6;
    text(M, y - 10, toWinAnsi(r.total.label), 10, false, '0.35 0.35 0.4');
    rightText(W - M, y - 12, toWinAnsi(r.total.value), 14, true, '0.1 0.12 0.25');
    y -= 22;
  }
  line(M, y, W - M, y, 0.7, 0.8);
  y -= 14;

  // Bar chart
  const chart = (r.chart || []).filter((d) => Number.isFinite(d.value));
  if (chart.length >= 2 && chart.length <= 36) {
    const ch = 110, max = Math.max(...chart.map((d) => d.value), 1);
    const slot = (W - 2 * M) / chart.length, bw = Math.min(28, slot * 0.7);
    const base = y - ch;
    line(M, base, W - M, base, 0.75, 0.5);
    chart.forEach((d, i) => {
      const h = Math.max(0, (d.value / max) * (ch - 8));
      const x = M + i * slot + (slot - bw) / 2;
      if (h > 0) ops.push(`0.36 0.42 0.95 rg ${n(x)} ${n(base)} ${n(bw)} ${n(h)} re f`);
      const lab = fit(toWinAnsi(d.label), 6.5, slot - 2);
      text(M + i * slot + (slot - textWidth(lab, 6.5)) / 2, base - 9, lab, 6.5, false, '0.4 0.4 0.45');
    });
    y = base - 24;
  }

  // Table
  if (!rows.length) {
    text(M, y - 10, 'No records in this period.', 10, false, '0.4 0.4 0.45');
    y -= 24;
  } else {
    const cols = header.length, avail = W - 2 * M, pad = 8;
    const natural = header.map((h, i) => Math.max(textWidth(h, 8.5, true), ...rows.map((row) => textWidth(row[i] || '', 8.5))) + pad);
    const total = natural.reduce((a, b) => a + b, 0);
    let widths = natural;
    if (total > avail) {
      // Shrink the widest columns first so short numeric columns stay intact.
      widths = [...natural];
      let excess = total - avail;
      while (excess > 0.5) {
        const maxW = Math.max(...widths);
        const idx = widths.indexOf(maxW);
        const second = Math.max(...widths.filter((_, i) => i !== idx), 40);
        const cut = Math.min(excess, Math.max(maxW - second, 4));
        widths[idx] -= cut; excess -= cut;
      }
    } else widths = natural.map((w) => w + (avail - total) / cols);
    const numeric = header.map((_, i) => rows.every((row) => !row[i] || /^[-+~]?\s*([A-Z]{2,3}\s?|[$£€¥]|Rs\s)?[-+]?[\d.,]+\s*(%|[A-Z]{3})?$|^—$|^-$/.test(row[i].trim())));
    const rowH = 15;
    const drawHead = () => {
      let x = M;
      header.forEach((h, i) => {
        const s = fit(h, 8.5, widths[i] - pad, true);
        if (numeric[i]) rightText(x + widths[i] - pad / 2, y - 10, s, 8.5, true, '0.3 0.3 0.35'); else text(x + pad / 2, y - 10, s, 8.5, true, '0.3 0.3 0.35');
        x += widths[i];
      });
      y -= rowH; line(M, y + 2, W - M, y + 2, 0.6, 0.6);
    };
    drawHead();
    rows.forEach((row, ri) => {
      if (y - rowH < M + 24) { newPage(); drawHead(); }
      if (ri % 2 === 1) ops.push(`0.965 0.97 0.985 rg ${n(M)} ${n(y - rowH + 3)} ${n(avail)} ${n(rowH)} re f`);
      let x = M;
      row.forEach((v, i) => {
        const s = fit(v || '', 8.5, widths[i] - pad);
        if (numeric[i]) rightText(x + widths[i] - pad / 2, y - 9, s, 8.5, false); else text(x + pad / 2, y - 9, s, 8.5, false);
        x += widths[i];
      });
      y -= rowH;
    });
    line(M, y + 2, W - M, y + 2, 0.7, 0.6);
    y -= 10;
  }

  // Notes (wrapped)
  for (const note of r.notes || []) {
    const words = toWinAnsi(note).split(' ');
    let cur = '';
    const flush = () => { if (y < M + 20) newPage(); text(M, y - 8, cur, 7.5, false, '0.45 0.45 0.5'); y -= 11; cur = ''; };
    for (const w of words) { if (textWidth(cur ? cur + ' ' + w : w, 7.5) > W - 2 * M) flush(); cur = cur ? cur + ' ' + w : w; }
    if (cur) flush();
    y -= 3;
  }
  pages.push(ops);

  // Footer with page numbers
  pages.forEach((p, i) => {
    const label = `SUBSCOPE  ·  Page ${i + 1} of ${pages.length}`.replace('·', '·');
    p.push(`0.55 0.55 0.6 rg BT /F1 7.5 Tf ${n(W - M - textWidth(label, 7.5))} ${n(M - 18)} Td ${pdfStr(label)} Tj ET`);
  });

  // Assemble objects
  const objs = [];
  const add = (body) => { objs.push(body); return objs.length; };
  const catalogId = add(null), pagesId = add(null);
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  for (const p of pages) {
    const stream = p.join('\n');
    const cid = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cid} 0 R >>`));
  }
  objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const info = add(`<< /Title ${pdfStr(title)} /Producer (SUBSCOPE) >>`);

  let out = '%PDF-1.4\n%âãÏÓ\n';
  const offsets = [];
  objs.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
