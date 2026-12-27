/* QRARG Experts: reads a CV in the browser (PDF, Word .docx or plain text) and sorts it into profile sections.
   Nothing is sent or saved here: the editor shows the result so the member can check it first. */

/* ================================================================== reading files */
// Next to this folder (experts/vendor/pdfjs), so it works wherever the Experts app is served from.
const VENDOR = new URL('../vendor/pdfjs/', import.meta.url).href;
let pdfjsLib = null;

/**
 * Text lines of a CV file, in reading order.
 * Each line: { text, parts, size, gap, big, heading, bold, bullet, page }.
 * parts: pieces of the line separated by wide spaces or tabs (for example a job title and its dates).
 * gap: blank space above the line, in line heights.
 */
export async function readCvFile(file, onProgress) {
  const name = String(file.name || '').toLowerCase();
  if (file.size > 10 * 1024 * 1024) throw new Error('That file is larger than 10 MB. Use a smaller PDF.');
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) return readPdf(file, onProgress); // %PDF
  if (head[0] === 0x50 && head[1] === 0x4b && name.endsWith('.docx')) return readDocx(file); // PK (zip)
  if (name.endsWith('.doc')) throw new Error('Old Word files (.doc) cannot be read. Save your CV as PDF or .docx and try again.');
  if (/\.(txt|md|text)$/.test(name) || String(file.type).startsWith('text/')) return linesFromText(await file.text());
  throw new Error('Use a PDF or a Word (.docx) file, or paste the text of your CV.');
}

/** Lines from pasted or plain text. */
export function linesFromText(text) {
  const out = [];
  let gap = 0;
  for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    if (!raw.trim()) {
      gap += 1;
      continue;
    }
    const parts = raw.split(/\t+| {3,}/).map(tidy).filter(Boolean);
    out.push(makeLine(parts, { gap: out.length ? gap : 9 }));
    gap = 0;
  }
  return finishLines(out);
}

async function readPdf(file, onProgress) {
  if (!pdfjsLib) {
    pdfjsLib = await import(`${VENDOR}pdf.min.mjs`);
    pdfjsLib.GlobalWorkerOptions.workerSrc = `${VENDOR}pdf.worker.min.mjs`;
  }
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true }).promise;
  const out = [];
  try {
    const pages = Math.min(doc.numPages, 25);
    for (let n = 1; n <= pages; n++) {
      onProgress?.(n, pages);
      const page = await doc.getPage(n);
      const { width } = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      out.push(...pdfPageLines(content.items, width, n));
    }
  } finally {
    doc.destroy();
  }
  if (out.length < 3) throw new Error('No text was found in this PDF. It may be a scanned picture: save your CV as a PDF from Word or Google Docs, or paste the text.');
  return finishLines(out);
}

/** Groups a PDF page's text pieces into lines in reading order. A two-column layout is read one column at a time. */
function pdfPageLines(items, pageWidth, page) {
  const bits = items
    .filter((it) => typeof it.str === 'string' && it.str.trim())
    .map((it) => ({ x: it.transform[4], y: it.transform[5], w: it.width || 0, h: Math.abs(it.transform[3]) || it.height || 10, s: it.str }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const b of bits) {
    const r = rows[rows.length - 1];
    if (r && Math.abs(r.y - b.y) <= Math.max(1.5, Math.min(r.h, b.h) * 0.5)) {
      r.bits.push(b);
      r.h = Math.max(r.h, b.h);
    } else rows.push({ y: b.y, h: b.h, bits: [b] });
  }
  rows.forEach((r) => r.bits.sort((a, b) => a.x - b.x));
  const split = findGutter(rows, pageWidth);
  if (split == null) return streamLines(rows, page, 0);
  const across = (r) => r.bits.some((b) => b.x < split - 1 && b.x + b.w > split + 1);
  // Each column's half of a row keeps only its own size and height.
  const half = (r, keep) => ({ bits: keep, y: Math.max(...keep.map((b) => b.y)), h: Math.max(...keep.map((b) => b.h)) });
  const left = rows.map((r) => (across(r) ? r.bits : r.bits.filter((b) => b.x < split))).map((keep, i) => keep.length && half(rows[i], keep)).filter(Boolean);
  const right = rows.map((r) => (across(r) ? [] : r.bits.filter((b) => b.x >= split))).map((keep, i) => keep.length && half(rows[i], keep)).filter(Boolean);
  return [...streamLines(left, page, 0), ...streamLines(right, page, 1)];
}

/**
 * Finds the space between two columns: an x position that (almost) no line crosses, with text on both sides
 * of it in many lines, and a right column that starts at the same x each time. Right-aligned dates do not count.
 */
function findGutter(rows, pageWidth) {
  if (rows.length < 8) return null;
  const text = (list) => list.map((b) => b.s).join(' ').trim();
  const found = [];
  for (let x = Math.round(pageWidth * 0.22); x <= pageWidth * 0.78; x += 2) {
    let cross = 0;
    const starts = [];
    for (const r of rows) {
      if (r.bits.some((b) => b.x < x - 1 && b.x + b.w > x + 1)) {
        cross++;
        continue;
      }
      const L = r.bits.filter((b) => b.x + b.w <= x);
      const R = r.bits.filter((b) => b.x >= x);
      if (!L.length || !R.length) continue;
      const lt = text(L);
      const rt = text(R);
      if (lt.length < 3 || rt.length < 3 || isDateText(rt) || isPlaceText(rt) || isDateText(lt)) continue;
      starts.push(Math.round(R[0].x / 4));
    }
    if (cross > Math.max(2, rows.length * 0.1) || starts.length < Math.max(3, rows.length * 0.12)) continue;
    const counts = {};
    starts.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
    if (Math.max(...Object.values(counts)) < starts.length * 0.4) continue;
    found.push({ x, cross, both: starts.length });
  }
  if (!found.length) return null;
  const top = Math.max(...found.map((f) => f.both));
  const best = found.filter((f) => f.both >= top * 0.9);
  const least = Math.min(...best.map((f) => f.cross));
  const xs = best.filter((f) => f.cross === least).map((f) => f.x);
  return xs[Math.floor(xs.length / 2)];
}

const CONTACT_START = /^(\S+@\S+|https?:\/\/|www\.|\S+\.(com|org|net|edu|io|dev|ai|me|info|co|bd|uk|in)(\/|\b)|\(?\+?\d[\d\s().-]{7,})/i;
const capsText = (s) => {
  const letters = s.replace(/[^A-Za-z]/g, '');
  return letters.length >= 4 && letters === letters.toUpperCase();
};
/** Lines of one column: rows put back together where text wrapped, split into parts at wide gaps. */
function streamLines(rows, page, column) {
  // A title and its dates that both wrapped onto a second line ("March 2021 –" / "Present"): put each piece back.
  for (let i = 0; i + 1 < rows.length; i++) {
    const A = rows[i];
    const B = rows[i + 1];
    const last = A.bits[A.bits.length - 1];
    if (A.bits.length < 2 || !DANGLING_DATE.test(last.s) || A.y - B.y > A.h * 1.7) continue;
    const home = B.bits.map((b) => A.bits.find((a) => Math.abs(a.x - b.x) <= 3));
    if (home.some((a) => !a)) continue;
    B.bits.forEach((b, k) => {
      home[k].s = `${home[k].s.trimEnd()} ${b.s.trim()}`;
      home[k].w = Math.max(home[k].w, b.w);
    });
    rows.splice(i + 1, 1);
  }
  const lines = rows.map((r) => {
    const segs = [];
    for (const b of r.bits) {
      const s = segs[segs.length - 1];
      const gap = s ? b.x - s.x1 : 0;
      if (s && gap < Math.max(r.h * 1.5, 12)) {
        s.text += gap > r.h * 0.15 && !/\s$/.test(s.text) && !/^\s/.test(b.s) ? ` ${b.s}` : b.s;
        s.x1 = Math.max(s.x1, b.x + b.w);
      } else segs.push({ x0: b.x, x1: b.x + b.w, text: b.s });
    }
    const parts = segs.map((s) => ({ ...s, text: tidy(s.text) })).filter((s) => s.text);
    return { y: r.y, h: r.h, parts, x0: parts[0]?.x0 ?? 0, x1: parts[parts.length - 1]?.x1 ?? 0 };
  }).filter((l) => l.parts.length);
  if (!lines.length) return [];
  // A line that stopped because the next word did not fit is joined with the next line.
  // The right edge of the column is measured on body text, not on a large name or heading.
  const sizes = lines.map((l) => l.h).sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)];
  const edge = Math.max(...lines.filter((l) => Math.abs(l.h - body) <= body * 0.15).map((l) => l.x1));
  const joinable = (A, B) => {
    const a = A.last;
    const t = B.parts[0].text;
    if (A.parts.length !== 1 || B.parts.length !== 1 || a.y - B.y > a.h * 1.6 || Math.abs(a.h - B.h) > 0.6 || Math.abs(B.x0 - A.x0) > 3) return false;
    if (BULLET_RE.test(t) || NUM_RE.test(t) || CONTACT_START.test(t) || /:$/.test(A.parts[0].text) || capsText(A.parts[0].text) || capsText(t)) return false;
    const word = t.split(' ')[0];
    return edge - a.x1 < (B.x1 - B.x0) * (word.length / t.length) + a.h * 0.5;
  };
  const joined = [];
  for (const l of lines) {
    const prev = joined[joined.length - 1];
    if (prev && joinable(prev, l)) {
      const glue = /\S*(\/|\.(com|org|net|edu)\S*)[?/=&#_-]$/.test(prev.parts[0].text) ? '' : ' ';
      prev.parts[0].text += glue + l.parts[0].text;
      prev.last = l;
    } else joined.push({ ...l, parts: l.parts.map((p) => ({ ...p })), last: l });
  }
  // Bullets drawn as pictures leave no character: an indented sentence is a bullet point.
  const counts = {};
  joined.forEach((l) => { counts[Math.round(l.x0)] = (counts[Math.round(l.x0)] || 0) + 1; });
  const base = Number(Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]);
  let prev = null;
  return joined.map((l) => {
    const gap = prev ? Math.max(0, (prev.last.y - l.y - l.h) / Math.max(l.h, 1)) : page === 1 && column === 0 ? 9 : column ? 1.5 : 0.7;
    prev = l;
    const line = makeLine(l.parts.map((x) => x.text), { size: l.h, gap, page });
    const t = line.text;
    if (!line.bullet && l.parts.length === 1 && l.x0 > base + 6 && l.x0 <= base + 40 && (/[.;]$/.test(t) || t.length >= 90) && !ANY_DATE.test(t) && !(ORG_STRONG.test(t) && !/[.;]$/.test(t))) line.bullet = true;
    return line;
  });
}

async function readDocx(file) {
  const xml = await unzipText(await file.arrayBuffer(), 'word/document.xml');
  if (!xml) throw new Error('This Word file could not be read. Save it as PDF and try again.');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const kids = (el, name) => [...el.children].filter((c) => c.localName === name);
  const out = [];
  let gap = 9;
  const paraInfo = (p) => {
    let text = '';
    let size = 0;
    let boldRuns = 0;
    let runs = 0;
    for (const r of p.getElementsByTagNameNS(W, 'r')) {
      let t = '';
      for (const c of r.children) {
        if (c.localName === 't') t += c.textContent;
        else if (c.localName === 'tab') t += '\t';
        else if (c.localName === 'br' || c.localName === 'cr') t += '\n';
      }
      if (!t.trim()) {
        text += t;
        continue;
      }
      runs++;
      const pr = kids(r, 'rPr')[0];
      const b = pr && kids(pr, 'b')[0];
      if (b && !/^(0|false)$/.test(b.getAttributeNS(W, 'val') || '')) boldRuns++;
      const sz = pr && kids(pr, 'sz')[0];
      if (sz && !size) size = Number(sz.getAttributeNS(W, 'val')) / 2 || 0;
      text += t;
    }
    const ppr = kids(p, 'pPr')[0];
    const style = ppr && kids(ppr, 'pStyle')[0]?.getAttributeNS(W, 'val');
    return { text, size, bold: runs > 0 && boldRuns === runs, heading: /heading|title/i.test(style || ''), bullet: !!(ppr && kids(ppr, 'numPr')[0]) };
  };
  const push = (info, partsOverride) => {
    for (const piece of (partsOverride ? [null] : info.text.split('\n'))) {
      const parts = partsOverride || piece.split(/\t+| {3,}/).map(tidy).filter(Boolean);
      if (!parts.length) {
        gap += 1;
        continue;
      }
      out.push(makeLine(parts, { size: info.size, gap, heading: info.heading, bold: info.bold, bullet: info.bullet }));
      gap = 0;
    }
  };
  const walk = (node) => {
    for (const el of node.children) {
      if (el.localName === 'p') push(paraInfo(el));
      else if (el.localName === 'tbl') {
        for (const tr of kids(el, 'tr')) {
          const cells = kids(tr, 'tc').map((tc) => [...tc.getElementsByTagNameNS(W, 'p')].map(paraInfo).filter((x) => x.text.trim()));
          if (cells.some((c) => c.length > 8)) cells.forEach((c) => c.forEach((info) => push(info)));
          else {
            const rowsN = Math.max(0, ...cells.map((c) => c.length));
            for (let i = 0; i < rowsN; i++) {
              const infos = cells.map((c) => c[i]).filter(Boolean);
              const parts = infos.flatMap((x) => x.text.split(/\t+/)).map(tidy).filter(Boolean);
              if (parts.length) push({ ...infos[0], bullet: infos.some((x) => x.bullet) }, parts);
            }
          }
        }
      } else if (el.children.length) walk(el.localName === 'sdt' ? el.getElementsByTagNameNS(W, 'sdtContent')[0] || el : el);
    }
  };
  walk(doc.getElementsByTagNameNS(W, 'body')[0] || doc.documentElement);
  if (out.length < 3) throw new Error('No text was found in this Word file.');
  return finishLines(out);
}

/** Reads one file out of a zip (a .docx is a zip), using the browser's own decompression. */
async function unzipText(buf, wanted) {
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  for (let n = 0; n < count && p + 46 <= buf.byteLength; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen));
    if (name === wanted) {
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const data = new Uint8Array(buf, start, size);
      if (method === 0) return new TextDecoder().decode(data);
      if (method === 8) return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return null;
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

/* ================================================================== text helpers */
const tidy = (s) => String(s)
  .replace(/[\ue000-\uf8ff]/g, ' ') // icon-font glyphs (envelopes, phones) used by CV templates
  .replace(/[\u00a0\u2007\u202f\u200b]/g, ' ')
  .replace(/\ufb01/g, 'fi').replace(/\ufb02/g, 'fl').replace(/\ufb00/g, 'ff').replace(/\ufb03/g, 'ffi').replace(/\ufb04/g, 'ffl')
  .replace(/[\u2010\u2011\u2012\u2212]/g, '-').replace(/[\u2013\u2014\u2015]/g, '\u2013')
  .replace(/[\u2018\u2019\u201b\u2032]/g, "'").replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"')
  .replace(/\s+/g, ' ')
  .trim();

const BULLET_RE = /^([•●▪◦■□◆◇➢➤►▶‣⁃∙·✓✔*]|-(?=\s)|–(?=\s)|o(?=\s[A-Z]))\s*/;
const NUM_RE = /^(\[\d{1,3}\]|\(\d{1,3}\)|\d{1,3}[.)](?=\s)|[JCBPTR]\d{1,3}[.):]?(?=\s))\s*/;

function makeLine(parts, o = {}) {
  let first = parts[0] || '';
  let bullet = !!o.bullet;
  let num = false;
  if (BULLET_RE.test(first)) {
    first = first.replace(BULLET_RE, '');
    bullet = true;
  } else if (NUM_RE.test(first)) num = true;
  const p = [first, ...parts.slice(1)].map((x) => x.trim()).filter(Boolean);
  return { text: p.join(' | '), parts: p, size: o.size || 0, gap: o.gap ?? 0, heading: !!o.heading, bold: !!o.bold, bullet, num, page: o.page || 1, big: false };
}

function finishLines(lines) {
  const sizes = lines.filter((l) => l.size && l.text.length >= 20).map((l) => l.size).sort((a, b) => a - b);
  const body = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
  for (const l of lines) l.big = !!(body && l.size >= body * 1.12);
  lines.body = body;
  return lines;
}

/* ================================================================== dates, places, names */
const MON_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const YR = '(?:19[5-9]\\d|20[0-4]\\d)';
const PT = `(?:${MON}\\s*,?\\s*${YR}|(?:0?[1-9]|1[0-2])\\s*[/.]\\s*${YR}|${YR}\\s*[/.]\\s*(?:0?[1-9]|1[0-2])(?!\\d)|${YR})`;
const NOW = '(?:present|current(?:ly)?|now|today|till\\s+(?:date|now)|to\\s+date|ongoing|continuing|running)';
const RANGE_RE = new RegExp(`(${PT})\\s*(?:-|–|to|until|till)\\s*(${PT}|${NOW})`, 'i');
const SINCE_RE = new RegExp(`(?:since|from)\\s+(${PT})|(${PT})\\s*(?:-|–)?\\s*(?:onwards?|to\\s+date)|(${PT})\\s*[-–]\\s*$`, 'i');
const NOW_RE = new RegExp(`^${NOW}$`, 'i');
/** A date range cut off at the end of a line: "March 2021 –" or "May 2017 – Aug". */
const DANGLING_DATE = new RegExp(`(?:\\d{4}\\s*(?:[-–]|to)|[-–]\\s*${MON})\\s*$`, 'i');
const YEAR_G = new RegExp(`\\b${YR}\\b`, 'g');
const ANY_DATE = new RegExp(`\\b${PT}\\b`, 'i');

function parsePoint(s) {
  const t = String(s).toLowerCase();
  const y = Number(t.match(/(19|20)\d{2}/)[0]);
  let m = null;
  const word = t.match(/[a-z]{3,}/);
  if (word) {
    const i = MON_NAMES.indexOf(word[0].slice(0, 3));
    if (i >= 0) m = i + 1;
  } else {
    const mm = t.match(/^(\d{1,2})\s*[/.]/) || t.match(/[/.]\s*(\d{1,2})$/);
    if (mm) m = Number(mm[1]);
  }
  return { y, m };
}
const ymOf = (p) => `${p.y}-${String(p.m || 1).padStart(2, '0')}`;

/** The first date range in a text: { start, end, current, text } or null. */
export function findRange(text) {
  const r = String(text).match(RANGE_RE);
  if (r) {
    let start = parsePoint(r[1]);
    let end = NOW_RE.test(r[2].trim()) ? null : parsePoint(r[2]);
    if (end && (end.y < start.y || (end.y === start.y && (end.m || 12) < (start.m || 1)))) [start, end] = [end, start];
    return { start, end, current: !end, text: r[0] };
  }
  const s = String(text).match(SINCE_RE);
  if (s) return { start: parsePoint(s[1] || s[2] || s[3]), end: null, current: true, text: s[0] };
  return null;
}
function isDateText(s) {
  const t = String(s).trim();
  if (!ANY_DATE.test(t)) return false;
  return t.replace(RANGE_RE, '').replace(new RegExp(PT, 'gi'), '').replace(new RegExp(NOW, 'gi'), '').replace(/[\s,()|–\-./]|expected|since|from|onwards?/gi, '').length < 4;
}

const COUNTRIES = ['Bangladesh', 'India', 'Pakistan', 'Nepal', 'Sri Lanka', 'Bhutan', 'Maldives', 'Myanmar', 'Malaysia', 'Singapore', 'Indonesia', 'Thailand', 'Vietnam', 'Philippines', 'Brunei', 'China', 'Hong Kong', 'Taiwan', 'Japan', 'South Korea', 'Korea', 'Saudi Arabia', 'United Arab Emirates', 'UAE', 'Qatar', 'Kuwait', 'Oman', 'Bahrain', 'Jordan', 'Lebanon', 'Iraq', 'Iran', 'Turkey', 'Türkiye', 'Egypt', 'Morocco', 'Nigeria', 'Kenya', 'Ghana', 'Ethiopia', 'South Africa', 'United Kingdom', 'UK', 'England', 'Scotland', 'Wales', 'Ireland', 'Germany', 'France', 'Italy', 'Spain', 'Portugal', 'Netherlands', 'Belgium', 'Luxembourg', 'Switzerland', 'Austria', 'Sweden', 'Norway', 'Denmark', 'Finland', 'Poland', 'Czech Republic', 'Hungary', 'Romania', 'Greece', 'Russia', 'Ukraine', 'United States', 'United States of America', 'USA', 'U.S.A.', 'US', 'Canada', 'Mexico', 'Brazil', 'Argentina', 'Chile', 'Colombia', 'Australia', 'New Zealand'];
const COUNTRY_NAME = { UK: 'United Kingdom', England: 'United Kingdom', Scotland: 'United Kingdom', Wales: 'United Kingdom', UAE: 'United Arab Emirates', USA: 'United States', 'U.S.A.': 'United States', US: 'United States', 'United States of America': 'United States', Korea: 'South Korea', Türkiye: 'Turkey' };
const COUNTRY_RE = new RegExp(`(?:^|[\\s,(])(${COUNTRIES.map((c) => c.replace(/\./g, '\\.')).sort((a, b) => b.length - a.length).join('|')})(?=$|[\\s,).])`);
const countryIn = (s) => {
  const m = String(s).match(COUNTRY_RE);
  return m ? COUNTRY_NAME[m[1]] || m[1] : '';
};
function isPlaceText(s) {
  const t = String(s).trim();
  if (t.length > 50 || /\d{3,}/.test(t)) return false;
  const c = countryIn(t);
  return !!c && t.replace(COUNTRY_RE, '').replace(/[,\s]/g, '').length <= 22;
}

/* Words that mark an organisation. The weak ones also appear in job titles ("Software Engineer", "Lab Assistant"). */
const ORG_STRONG = /\b(universit(y|ies)|institute|institution|college|school|academy|polytechnic|madrasa|ltd\.?|limited|inc\.?|llc|plc|corp(oration)?\.?|company|co\.|agency|ministry|bank|hospital|clinic|foundation|organi[sz]ation|pvt|gmbh|bhd|sdn|s\.a\.|council|commission|authority|board|government|army|navy|air force|police|bureau|directorate|trust|society|association)\b/i;
const ORG_WEAK = /\b(group|lab(oratory|oratories|s)?|cent(er|re)|technologies|solutions|systems|software|industries|enterprises?|telecom|pharma(ceuticals)?|consult(ing|ancy)|services|studio|network|startup|r&d|department of)\b/i;
const ORG_RE = new RegExp(`${ORG_STRONG.source}|${ORG_WEAK.source}`, 'i');
const TITLE_RE = /\b(professor|lecturer|teacher|instructor|tutor|engineer|developer|programmer|manager|assistant|associate|researcher|scientist|analyst|intern|internship|trainee|director|head|chair(man|person)?|dean|consultant|officer|fellow|post-?doc(toral)?|coordinator|designer|lead|specialist|technician|architect|advis[eo]r|executive|administrator|supervisor|founder|co-founder|ceo|cto|coo|president|secretary|editor|reviewer|volunteer|member|representative|ambassador|demonstrator|student|candidate|graduate|ra|ta)\b/i;
const DEPT_RE = /^(department|dept\.?|school|faculty|division|centre|center|institute|unit|wing) (of|for)\b/i;
const isOrg = (p) => !DEPT_RE.test(p) && (ORG_STRONG.test(p) || (ORG_WEAK.test(p) && !TITLE_RE.test(p)));
const isTitle = (p) => TITLE_RE.test(p) && !ORG_STRONG.test(p) && !DEPT_RE.test(p);
/** Takes the job title and the organisation out of a list of pieces (a strong organisation word wins over a weak one). */
function takeTitleAndOrg(ps) {
  const out = { position: '', institution: '', department: '' };
  const di = ps.findIndex((p) => DEPT_RE.test(p));
  if (di >= 0 && ps.length > 1) out.department = ps.splice(di, 1)[0];
  const ti = ps.findIndex(isTitle);
  if (ti >= 0) out.position = ps.splice(ti, 1)[0];
  let oi = ps.findIndex((p) => ORG_STRONG.test(p) && !DEPT_RE.test(p));
  if (oi < 0) oi = ps.findIndex(isOrg);
  if (oi >= 0) out.institution = ps.splice(oi, 1)[0];
  if (!out.department) {
    const li = ps.findIndex((p) => /\b(lab(oratory)?|cent(er|re)|group|unit|division|wing)\b/i.test(p) && p.split(' ').length <= 8);
    if (li >= 0 && out.institution) out.department = ps.splice(li, 1)[0];
  }
  return out;
}
const HONORIFIC_RE = /^(dr|prof|professor|engr|eng|mr|mrs|ms|miss|mx)\.?\s+/i;

const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE_RE = /\(?(?:\+|00)?\d[\d\s().-]{7,18}\d/g;
const LINK_RES = [
  ['linkedin_url', /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/(?:in|pub)\/[\w%.-]+\/?/i],
  ['google_scholar_url', /(?:https?:\/\/)?scholar\.google\.[a-z.]+\/citations\?[\w=&%.-]*user=[\w-]+[\w=&%.-]*/i],
  ['researchgate_url', /(?:https?:\/\/)?(?:www\.)?researchgate\.net\/profile\/[\w.%-]+/i],
  ['scopus_url', /(?:https?:\/\/)?(?:www\.)?scopus\.com\/authid\/detail\.uri\?authorId=\d+/i],
  ['github_url', /(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+\/?/i],
  ['facebook_url', /(?:https?:\/\/)?(?:www\.|m\.)?facebook\.com\/[\w.-]+\/?/i],
  ['twitter_url', /(?:https?:\/\/)?(?:www\.)?(?:twitter|x)\.com\/[\w]+\/?/i],
];
const ORCID_RE = /\b(\d{4}-\d{4}-\d{4}-\d{3}[\dX])\b/;
const URL_RE = /(?:https?:\/\/|www\.|\b(?:github\.com|gitlab\.com|bitbucket\.org)\/)[^\s|,;()<>"]+/gi;
const withHttps = (u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`).replace(/[.,;)]+$/, '');

/* ================================================================== section headings */
const SECTION_ALIASES = {
  summary: ['summary', 'profile', 'professional profile', 'professional summary', 'career summary', 'personal statement', 'about me', 'about', 'objective', 'career objective', 'objectives', 'research statement', 'overview', 'biography', 'bio', 'introduction', 'personal profile summary'],
  interests: ['research interests', 'research interest', 'areas of interest', 'research areas', 'research area', 'research focus', 'interests', 'fields of interest', 'areas of expertise', 'expertise', 'areas of specialization', 'specialization', 'research expertise'],
  education: ['education', 'educational background', 'educational qualifications', 'educational qualification', 'academic qualifications', 'academic qualification', 'academic background', 'qualifications', 'academic profile', 'academic credentials', 'degrees', 'education and qualifications', 'academic record', 'academic records'],
  experience: ['experience', 'work experience', 'professional experience', 'employment', 'employment history', 'employment record', 'work history', 'career history', 'professional history', 'positions held', 'positions', 'appointments', 'academic appointments', 'academic experience', 'academic positions', 'research experience', 'industry experience', 'industrial experience', 'professional appointments', 'career', 'job experience', 'teaching and research experience', 'research and teaching experience', 'work', 'relevant experience', 'professional career'],
  teaching: ['teaching', 'teaching experience', 'courses taught', 'subjects taught', 'courses conducted', 'teaching activities', 'teaching portfolio', 'courses i teach', 'taught courses'],
  supervision: ['supervision', 'student supervision', 'thesis supervision', 'students supervised', 'supervised students', 'research supervision', 'postgraduate supervision', 'undergraduate supervision', 'theses supervised', 'mentoring'],
  publications: ['publications', 'publication', 'selected publications', 'list of publications', 'research publications', 'journal publications', 'journal articles', 'journal papers', 'journals', 'conference publications', 'conference papers', 'conference proceedings', 'conferences', 'peer reviewed publications', 'peer-reviewed publications', 'peer reviewed journal articles', 'papers', 'research papers', 'books', 'book chapters', 'articles', 'refereed journal papers', 'refereed conference papers', 'preprints', 'manuscripts under review', 'submitted papers', 'theses'],
  skills: ['skills', 'technical skills', 'key skills', 'core skills', 'computer skills', 'it skills', 'core competencies', 'competencies', 'skills and expertise', 'technical expertise', 'tools', 'tools and technologies', 'programming skills', 'software skills', 'technologies', 'soft skills', 'software', 'programming', 'technical proficiency', 'skill set', 'skills and competencies', 'technical competencies'],
  languages: ['languages', 'language', 'language skills', 'language proficiency', 'languages known', 'linguistic proficiency'],
  awards: ['awards', 'honors', 'honours', 'awards and honors', 'awards and honours', 'honors and awards', 'honours and awards', 'achievements', 'awards and achievements', 'achievements and awards', 'scholarships', 'scholarships and awards', 'awards and scholarships', 'fellowships', 'fellowships and awards', 'recognition', 'recognitions', 'distinctions', 'prizes', 'accomplishments', 'awards and recognitions'],
  training: ['training', 'trainings', 'workshops', 'workshops attended', 'trainings and workshops', 'training and workshops', 'workshops and trainings', 'professional development', 'short courses', 'courses and training', 'courses', 'courses attended', 'seminars', 'seminars and workshops', 'workshops and seminars', 'continuing education', 'online courses', 'professional training', 'training courses', 'conferences and workshops attended', 'conferences attended'],
  certifications: ['certifications', 'certificates', 'certification', 'licenses', 'licenses and certifications', 'certifications and licenses', 'licences', 'professional certifications', 'certificates and licenses'],
  memberships: ['memberships', 'professional memberships', 'membership', 'affiliations', 'professional affiliations', 'professional bodies', 'membership of professional bodies', 'professional membership', 'memberships and affiliations', 'affiliations and memberships'],
  projects: ['projects', 'research projects', 'selected projects', 'academic projects', 'key projects', 'project experience', 'major projects', 'personal projects', 'projects undertaken', 'thesis and projects', 'projects and research'],
  grants: ['grants', 'research grants', 'funding', 'grants and funding', 'research funding', 'funded projects', 'grants and awards received'],
  patents: ['patents', 'patent', 'patents and inventions', 'intellectual property'],
  talks: ['talks', 'invited talks', 'presentations', 'conference presentations', 'keynotes', 'keynote speeches', 'invited lectures', 'seminars given', 'talks and presentations', 'invited speaker'],
  service: ['professional service', 'academic service', 'service', 'editorial roles', 'editorial board', 'editorial boards', 'editorial activities', 'reviewer', 'reviewing', 'peer review', 'journal reviewer', 'reviewer activities', 'reviewing activities', 'committees', 'committee memberships', 'administrative experience', 'administrative roles', 'administrative responsibilities', 'leadership', 'leadership experience', 'leadership and service'],
  volunteer: ['volunteer', 'volunteering', 'volunteer experience', 'volunteer work', 'community service', 'extracurricular activities', 'extra-curricular activities', 'extra curricular activities', 'co-curricular activities', 'activities'],
  references: ['references', 'referees', 'reference', 'references available upon request'],
  personal: ['personal information', 'personal details', 'personal data', 'personal particulars', 'contact', 'contact information', 'contact details', 'contacts', 'personal info'],
  hobbies: ['hobbies', 'hobbies and interests', 'personal interests', 'interests and hobbies'],
};
const ALIAS = new Map();
for (const [key, list] of Object.entries(SECTION_ALIASES)) for (const a of list) ALIAS.set(a, key);
const ALIASES_LONG_FIRST = [...ALIAS.keys()].sort((a, b) => b.length - a.length);
const CUSTOM_TITLES = { projects: 'Projects', grants: 'Grants & funding', patents: 'Patents', talks: 'Talks & presentations', service: 'Professional service', volunteer: 'Volunteering & activities' };

const normHead = (s) => String(s).toLowerCase().replace(/&/g, ' and ').replace(/\(.*?\)/g, ' ').replace(/^(?:[ivx]+|\d+)[.)]\s+/, '').replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim();
const sentence = (s) => {
  const t = tidy(s).replace(/[:\s]+$/, '');
  return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t;
};

/** Is this line a section heading? Returns { key, title, inline } or null. */
function headingOf(line, afterFirst) {
  const raw = line.text;
  // "Languages: English, Bengali" on one line: a small section of its own.
  const inl = raw.match(/^([A-Za-z][A-Za-z &/-]{2,40}?)\s*:\s+(.{2,})$/);
  if (inl && line.parts.length === 1) {
    const key = ALIAS.get(normHead(inl[1]));
    if (key && ['skills', 'languages', 'interests', 'certifications', 'memberships'].includes(key)) return { key, title: sentence(inl[1]), inline: inl[2] };
  }
  if (raw.length > 64 || line.parts.length > 2 || line.bullet || line.num) return null;
  if (line.parts.length === 2 && !isDateText(line.parts[1])) return null;
  const text = line.parts[0];
  const n = normHead(text);
  if (!n || n.split(' ').length > 6) return null;
  if (ALIAS.has(n)) return { key: ALIAS.get(n), title: sentence(text) };
  const letters = text.replace(/[^A-Za-z]/g, '');
  const caps = letters.length >= 4 && letters === letters.toUpperCase();
  const words = n.split(' ').length;
  const strong = line.heading || line.big || ((caps || line.bold) && words <= 5);
  if (!strong) return null;
  for (const a of ALIASES_LONG_FIRST) if (` ${n} `.includes(` ${a} `)) return { key: ALIAS.get(a), title: sentence(text) };
  // An unknown heading after the first known one: kept as a section of its own.
  const looksLikeHeading = (line.heading || line.big || (caps && line.gap >= 0.5)) && words <= 4 && !/\d|@|,/.test(text) && !TITLE_RE.test(text) && !ORG_RE.test(text);
  if (afterFirst && looksLikeHeading) return { key: 'other', title: sentence(text) };
  return null;
}

/* ================================================================== entries */
const isDetail = (l) => l.bullet || l.text.length > 110 || (/[.;]$/.test(l.text) && l.text.length > 60);
const lineText = (l) => l.parts.join(' | ');

/**
 * Splits a section into entries (jobs, degrees). An entry starts at a line with a date;
 * the first entry tells how many title lines come before its date line, and the others follow the same layout.
 */
function splitEntries(lines, isAnchor) {
  const idx = lines.map((l, i) => (!l.bullet && isAnchor(l) ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return splitLoose(lines);
  let k = 0;
  for (let j = idx[0] - 1; j >= 0 && k < 2; j--) {
    if (isDetail(lines[j]) || lines[j + 1].gap > 0.9) break;
    k++;
  }
  const starts = idx.map((a, n) => {
    let s = a;
    for (let j = a - 1, c = 0; c < k && j > (n ? idx[n - 1] : -1); j--, c++) {
      if (isDetail(lines[j]) || lines[j + 1].gap > 0.9) break;
      s = j;
    }
    return s;
  });
  starts[0] = 0;
  return starts.map((s, n) => lines.slice(s, n + 1 < starts.length ? starts[n + 1] : lines.length)).filter((e) => e.length);
}
/** Entries without dates: split at blank space, or where a new title line follows details. */
function splitLoose(lines) {
  const out = [];
  let cur = [];
  for (const l of lines) {
    const fresh = cur.length && (l.gap > 0.9 || (!isDetail(l) && isDetail(cur[cur.length - 1])) || l.num);
    if (fresh) {
      out.push(cur);
      cur = [];
    }
    cur.push(l);
  }
  if (cur.length) out.push(cur);
  return out;
}
/** One entry per line or bullet, with wrapped lines joined back together. */
function splitItems(lines) {
  const out = [];
  for (const l of lines) {
    const prev = out[out.length - 1];
    const wrapped = prev && !l.bullet && !l.num && l.gap < 0.5 && /^[a-z(]/.test(l.text) && !/[.:]$/.test(prev.text);
    if (wrapped) prev.text = `${prev.text} ${l.text}`;
    else out.push({ text: l.text, parts: [...l.parts] });
  }
  return out;
}
const pieces = (text) => String(text)
  .split(/\s*\|\s*|\s+–\s+|\s+-\s+|,\s+|\s+@\s+|\s+at\s+(?=[A-Z])/)
  .map((p) => p.replace(/^[(\s]+|[)\s.;:]+$/g, '').trim())
  .filter((p) => p && !/^[\d\s/.–-]+$/.test(p));
const cut = (s, n) => {
  const t = String(s || '').trim();
  return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t;
};

/* ================================================================== jobs */
const EMPLOYMENT = [[/part[\s-]?time/i, 'Part-time'], [/full[\s-]?time/i, 'Full-time'], [/\bcontract(ual)?\b/i, 'Contract'], [/\bvisiting\b/i, 'Visiting'], [/\badjunct\b/i, 'Adjunct'], [/\bintern(ship)?\b/i, 'Internship'], [/\bconsultan(t|cy)\b/i, 'Consultant'], [/\bvolunteer/i, 'Volunteer']];
function sectorGuess(position, org) {
  const t = `${position} ${org}`;
  if (/professor|lecturer|teacher|instructor|tutor|teaching assistant|demonstrator/i.test(position) || /universit|college|school|polytechnic|academy|madrasa/i.test(org)) return 'academic';
  if (/research|scientist|post-?doc|r&d|laborator/i.test(t)) return 'research';
  if (/ministry|government|govt|directorate|authority|commission|army|navy|air force|police|bureau|parliament|city corporation/i.test(org)) return 'government';
  if (/foundation|ngo|trust|charity|red crescent|red cross|unicef|undp|unesco|brac|society|association/i.test(org)) return 'ngo';
  if (/ltd|limited|inc\b|llc|plc|corp|company|technolog|solutions|systems|software|bank|group|industries|pvt|gmbh|bhd|sdn|telecom|pharma|consult|services|startup|enterprise/i.test(org)) return 'industry';
  return '';
}
function toJob(lines) {
  const header = lines.filter((l) => !isDetail(l));
  const details = lines.filter(isDetail);
  const all = lines.map(lineText).join(' | ');
  const range = findRange(header.map(lineText).join(' | ')) || findRange(all);
  let ps = pieces(header.map(lineText).join(' | ').replace(range ? range.text : '\u0000', ' ').replace(/\(\s*\)/g, ' '));
  const job = { position: '', institution: '', department: '', city: '', country: '', sector: '', employment_type: '', start: '', end: '', is_current: false, duration: '', details: '', _guess: [] };
  for (const [re, label] of EMPLOYMENT) {
    if (re.test(all)) {
      job.employment_type = label;
      break;
    }
  }
  ps = ps.map((p) => p.replace(/\(?\b(full|part)[\s-]?time\b\)?/gi, '').trim()).filter(Boolean);
  // place: a country, with the city just before it
  const ci = ps.findIndex((p) => isPlaceText(p) || COUNTRIES.includes(p));
  if (ci >= 0) {
    job.country = countryIn(ps[ci]);
    const own = ps[ci].replace(COUNTRY_RE, '').replace(/[,\s]+$/, '').trim();
    if (own && own.split(' ').length <= 3) job.city = own;
    else if (ci > 0 && ps[ci - 1].split(' ').length <= 3 && !ORG_RE.test(ps[ci - 1]) && !TITLE_RE.test(ps[ci - 1])) {
      job.city = ps[ci - 1];
      ps.splice(ci - 1, 1);
    }
    ps = ps.filter((p) => !(isPlaceText(p) || COUNTRIES.includes(p)));
  }
  Object.assign(job, takeTitleAndOrg(ps));
  if (!job.position && ps.length) job.position = ps.shift();
  if (!job.institution && ps.length) job.institution = ps.shift();
  if (!job.institution && job.department) {
    job.institution = job.department;
    job.department = '';
  }
  if (range) {
    job.start = ymOf(range.start);
    job.is_current = range.current;
    job.end = range.current ? '' : ymOf(range.end);
    if (!range.start.m || (range.end && !range.end.m)) job._guess.push('months');
  } else {
    const y = all.match(ANY_DATE);
    if (y) job.duration = y[0];
  }
  job.sector = sectorGuess(job.position, `${job.institution} ${job.department}`);
  if (!job.employment_type && /\bintern/i.test(job.position)) job.employment_type = 'Internship';
  if (!job.employment_type && job.position) {
    job.employment_type = 'Full-time';
    job._guess.push('type');
  }
  const extra = ps.filter((p) => p.length > 2);
  job.details = cut([...(extra.length ? [extra.join(', ')] : []), ...details.map((l) => `• ${l.text}`)].join('\n'), 2000);
  job.position = cut(job.position, 160);
  job.institution = cut(job.institution, 200);
  job.department = cut(job.department, 160);
  return job;
}

/* ================================================================== degrees */
const DEGREES = [
  ['phd', /\b(ph\.?\s?d\.?|doctor of philosophy|doctorate|d\.?\s?phil\.?|doctoral degree)(?![a-z])/i],
  ['masters', /\b(master(?:'?s)?(?: degree)?(?:\s+of\s+(?:science|engineering|arts|technology|business administration|philosophy|public health|education))?|m\.?\s?sc\.?(?:\s?engg?\.?)?|m\.?\s?eng\.?|m\.?\s?tech\.?|m\.?\s?phil\.?|mba|llm|mph|m\.?\s?ed\.?)(?![a-z])/i, /\b(M\.?\s?S|M\.?\s?A)\.?(?=\s|,|$)/],
  ['bachelors', /\b(bachelor(?:'?s)?(?: degree)?(?:\s+of\s+(?:science|engineering|arts|technology|business administration|commerce|education|medicine))?|b\.?\s?sc\.?(?:\s?engg?\.?)?|b\.?\s?eng\.?|b\.?\s?tech\.?|bba|ll\.?\s?b|mbbs|b\.?\s?com\.?)(?![a-z])/i, /\b(B\.?\s?S|B\.?\s?A|B\.?\s?E)\.?(?=\s|,|$)/],
  ['diploma', /\bdiploma\b/i],
  ['hsc', /\b(h\.?\s?s\.?\s?c\.?|higher secondary(?: certificate)?|a[\s-]levels?|isc|class 12|grade 12)(?![a-z])/i, /\bIntermediate\b/],
  ['ssc', /\b(s\.?\s?s\.?\s?c\.?|secondary school(?: certificate)?|o[\s-]levels?|matriculation|dakhil|class 10|grade 10)(?![a-z])/i],
  ['certificate', /\bcertificate\b/i],
];
/** The degree named in a text: { key, m } or null. */
function degreeOf(text) {
  for (const [key, re, caps] of DEGREES) {
    const m = String(text).match(re) || (caps && String(text).match(caps));
    if (m) return { key, m };
  }
  return null;
}
const NOT_DEGREE_LINE = /^(thesis|dissertation|supervisor|advisor|adviser|c?gpa|result|grade|courses?|relevant|major|minor|project|research)\b/i;
const isDegreeLine = (l) => !isDetail(l) && !NOT_DEGREE_LINE.test(l.text) && !!degreeOf(l.text);
const INST_RE = /\b(universit(y|ies)|institute|college|school|academy|polytechnic|madrasa|cadet|campus|iit|buet|kuet|ruet|cuet|board)\b/i;
const FIELD_RE = /\b(engineering|science|sciences|studies|technology|management|mathematics|physics|chemistry|biology|economics|business|commerce|arts|medicine|law|education|administration|informatics|computing|robotics|mechatronics|electronics|electrical|mechanical|civil|software|statistics|finance|accounting|marketing|architecture|design|humanities|literature|english|pharmacy|psychology|sociology|geography|history|philosophy|cse|eee|ece|me|ce|it)\b/i;
function toDegree(lines) {
  const all = lines.map(lineText).join(' | ');
  const ed = { degree: '', field_of_study: '', institution: '', location: '', start_year: null, end_year: null, is_current: false, cgpa: '', dissertation_title: '', supervisor_name: '', details: '', _guess: [] };
  let rest = all;
  const dl = lines.find(isDegreeLine);
  const dg = degreeOf(dl ? dl.text : all);
  if (dg) {
    const { key, m } = dg;
    ed.degree = key;
    const src = dl ? lineText(dl) : all;
    const at = all.indexOf(src) + src.indexOf(m[0]);
    const after = all.slice(at + m[0].length).replace(/^\s*\((?:hons?\.?|honours|honors|[A-Z][A-Za-z.\s]{1,9})\)/, ' ').replace(/^\s*(engg?\.?|eng\.?)(?=\s|,|$)/i, ' ');
    const f = after.match(/^\s*[,:–-]?\s*(?:\(([^)]{2,80})\)|(?:degree\s+)?(?:in|of)\s+(?:(?:science|engineering|arts)\s+in\s+)?([^,|;(]{2,120}))/i);
    if (f) ed.field_of_study = (f[1] || f[2]).replace(/\s+(from|at)\s+.*$/i, '').trim();
    rest = all.slice(0, at) + ' ' + (f ? after.replace(f[0], ' ') : after);
  }
  const range = findRange(all);
  if (range) {
    ed.start_year = range.start.y;
    if (range.current) ed.is_current = true;
    else ed.end_year = range.end.y;
    rest = rest.replace(range.text, ' ');
  } else {
    const years = all.match(YEAR_G) || [];
    if (years.length >= 2) {
      ed.start_year = Number(years[0]);
      ed.end_year = Number(years[years.length - 1]);
    } else if (years.length) ed.end_year = Number(years[0]);
    if (/expected|ongoing|present|current|running|pursuing|appeared/i.test(all)) ed.is_current = true;
    for (const y of years) rest = rest.replace(y, ' ');
  }
  const g = all.match(/\b(?:c\.?\s?gpa|gpa|grade|result|score|marks|division|class)\s*(?:obtained)?\s*[:–-]?\s*((?:\d(?:\.\d{1,2})?\s*(?:\/|out of)\s*\d(?:\.\d{1,2})?)|\d(?:\.\d{1,2})|first class|second class|first division|second division|distinction|merit|a\+?)/i) || all.match(/\b(\d\.\d{1,2}\s*\/\s*\d(?:\.\d{1,2})?)\b/);
  if (g) {
    ed.cgpa = cut(g[1].replace(/\s+/g, ' '), 30);
    rest = rest.replace(g[0], ' ');
  }
  const th = all.match(/\b(?:thesis|dissertation|final year project|project)(?:\s+title)?\s*[:–-]\s*([^|]{6,300})/i);
  if (th) {
    ed.dissertation_title = cut(th[1].replace(/^["']|["']$/g, ''), 300);
    rest = rest.replace(th[0], ' ');
  }
  const sv = all.match(/\b(?:[Ss]upervisor|[Aa]dvis[eo]r|[Ss]upervised by)\s*[:–-]?\s*((?:[Pp]rof(?:essor)?\.?|[Dd]r\.?)?\s*[A-Z][^|,;]{2,80})/);
  if (sv) {
    ed.supervisor_name = cut(sv[1], 120);
    rest = rest.replace(sv[0], ' ');
  }
  let ps = pieces(rest.replace(/\(\s*\)/g, ' ').replace(/\b(year|session|passing year)\s*:/gi, ' '));
  const li = ps.findIndex((p) => isPlaceText(p));
  if (li >= 0) ed.location = ps.splice(li, 1)[0];
  const ii = ps.findIndex((p) => INST_RE.test(p));
  if (ii >= 0) ed.institution = ps.splice(ii, 1)[0];
  if (ed.institution && !ed.location) {
    const c = countryIn(ed.institution);
    if (c && ed.institution.endsWith(c)) {
      ed.location = c;
      ed.institution = ed.institution.slice(0, -c.length).replace(/[,\s]+$/, '');
    }
  }
  ps = ps.filter((p) => !/^(hons?|honours|degree|major|minor|cgpa|gpa)$/i.test(p));
  if (!ed.field_of_study) {
    const fi = ps.findIndex((p) => FIELD_RE.test(p) && p.split(' ').length <= 8);
    if (fi >= 0) ed.field_of_study = ps.splice(fi, 1)[0];
    else if (/hsc|ssc/.test(ed.degree)) {
      const grp = all.match(/\b(science|commerce|humanities|arts|business studies)\b/i);
      if (grp) ed.field_of_study = sentence(grp[1]);
    }
  }
  if (!ed.institution && ps.length) ed.institution = ps.shift();
  if (!ed.location) {
    const pi = ps.findIndex((p) => /^\p{Lu}[\p{L}.'-]*(?: \p{Lu}[\p{L}.'-]*){0,2}$/u.test(p) && !FIELD_RE.test(p) && !ORG_RE.test(p) && !degreeOf(p) && !/^(year|session|result|hons?|grade)$/i.test(p));
    if (pi >= 0) ed.location = cut(ps.splice(pi, 1)[0], 120);
  }
  ed.field_of_study = cut(ed.field_of_study.replace(/^(in|of)\s+/i, ''), 160);
  ed.institution = cut(ed.institution, 200);
  ed.details = cut(lines.filter((l) => l.bullet).map((l) => `• ${l.text}`).join('\n'), 1000);
  return ed;
}

/* ================================================================== publications */
const PUB_KIND = (text) => {
  const t = String(text).toLowerCase();
  if (/\bpatent/.test(t)) return 'patent';
  if (/\b(ph\.?d\.?|master'?s?|m\.?sc\.?|b\.?sc\.?)?\s*(thesis|dissertation)\b/.test(t)) return 'thesis';
  if (/\b(arxiv|preprint|ssrn|biorxiv|techrxiv|research square)\b/.test(t)) return 'preprint';
  if (/\b(chapter|in:\s|edited by|\(eds?\.?\)|eds\.)/.test(t)) return 'book-chapter';
  if (/\b(conference|conf\.|proceedings|proc\.|symposium|workshop|congress|convention|summit|icra|iros|icassp|cvpr|iccit|iceeict|icece|tencon)\b/.test(t)) return 'conference-paper';
  if (/\b(journal|transactions|trans\.|letters|access|review|magazine|sensors|electronics|applied sciences|heliyon|plos one|nature|science)\b/.test(t)) return 'journal-article';
  if (/\b(report|white paper|technical report)\b/.test(t)) return 'report';
  if (/\bisbn\b|\bbook\b/.test(t)) return 'book';
  return '';
};
const PUBLISHER_RE = /\b(IEEE|Springer(?: Nature)?|Elsevier|Wiley|MDPI|ACM|Taylor\s*&\s*Francis|IOP(?: Publishing)?|Hindawi|Frontiers|SAGE|Emerald|Nature|PLOS|IET|Inderscience|IGI Global|De Gruyter|Cambridge University Press|Oxford University Press|World Scientific|Atlantis Press|AIP)\b/;

function splitAuthors(s) {
  const t = String(s).replace(/\bet\.?\s*al\.?/gi, '').replace(/[*†‡§¶]+/g, '').replace(/,?\s+(and|&)\s+/gi, ', ').replace(/,\s*,/g, ',').trim().replace(/(?<![A-Z])[,.]$/, '');
  const apa = /^[A-Z][\w'’-]+(?:\s[A-Z][\w'’-]+)?,\s*(?:[A-Z]\.\s*-?\s*)+(?:,|$)/.test(t);
  let names = t.split(/\s*[,;]\s*/);
  if (apa) {
    const toks = names;
    names = [];
    for (let i = 0; i < toks.length; i++) {
      const ini = toks[i + 1];
      if (ini && /^(?:[A-Z]\.?\s*-?\s*){1,4}$/.test(ini)) {
        names.push(`${ini.trim()} ${toks[i]}`);
        i++;
      } else names.push(toks[i]);
    }
  }
  return names.map((n) => n.replace(/\s+/g, ' ').trim()).filter((n) => n.length >= 2 && n.length <= 120 && /[A-Za-z]/.test(n) && n.split(' ').length <= 6).slice(0, 60);
}
const looksLikeAuthors = (s) => {
  const t = String(s);
  const initials = (t.match(/\b[A-Z]\.\s?/g) || []).length;
  return initials >= 2 || /\bet al\b/i.test(t) || (t.split(',').length >= 3 && t.split(',').every((x) => x.trim().split(' ').length <= 4));
};

export function parsePublication(raw, typeHint = '') {
  const out = { type: '', title: '', author_names: [], journal: '', publisher: '', year: null, volume: '', issue: '', pages: '', doi: '', is_ongoing: false, is_peer_reviewed: false };
  let t = String(raw).replace(NUM_RE, '').trim();
  const doi = t.match(/\b10\.\d{4,9}\/[^\s"<>,;]+/);
  if (doi) out.doi = doi[0].replace(/[.)\]]+$/, '');
  let s = t.replace(/(?:https?:\/\/)?(?:dx\.)?doi\.org\/\S+/gi, ' ').replace(/\bdoi\s*:?\s*10\.\S+/gi, ' ').replace(/\b10\.\d{4,9}\/\S+/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\b(under review|submitted|accepted|in press|forthcoming|to appear|in preparation|under revision|revision submitted)\b/i.test(s)) out.is_ongoing = true;
  const apaYear = s.match(/\((19[5-9]\d|20[0-4]\d)[a-z]?\)/);
  const years = s.match(YEAR_G) || [];
  out.year = Number(apaYear?.[1] || years[years.length - 1]) || null;
  let authors = '';
  let rest = '';
  const q = s.match(/"([^"]{8,400}?)[,.]?"/);
  if (q) {
    out.title = q[1];
    authors = s.slice(0, q.index);
    rest = s.slice(q.index + q[0].length);
  } else if (apaYear) {
    authors = s.slice(0, apaYear.index);
    const after = s.slice(apaYear.index + apaYear[0].length).replace(/^[.\s]+/, '');
    const end = after.search(/[.?!]\s+(?=[A-Z0-9])/);
    out.title = end > 0 ? after.slice(0, end + 1).replace(/\.$/, '') : after;
    rest = end > 0 ? after.slice(end + 1) : '';
  } else {
    const sents = s.split(/(?<=[.?!])\s+(?=[A-Z0-9"])/);
    if (sents.length >= 2 && looksLikeAuthors(sents[0])) {
      authors = sents[0];
      out.title = sents[1].replace(/\.$/, '');
      rest = sents.slice(2).join(' ');
    } else {
      out.title = (sents[0] || s).replace(/\.$/, '');
      if (sents[1] && looksLikeAuthors(sents[1])) {
        authors = sents[1];
        rest = sents.slice(2).join(' ');
      } else rest = sents.slice(1).join(' ');
    }
  }
  out.author_names = splitAuthors(authors.replace(/[,:\s]+$/, ''));
  rest = rest.replace(/^[\s,.:;]+/, '').replace(/^(in|in:)\s+/i, '');
  const venueEnd = rest.search(/,\s*(vol\.?|volume|no\.?|issue|pp\.?|pages?|art\.|article|\d{4}\b|\d+\s*\(|\d+\s*,|\d+\s*:)|\(\s*(19|20)\d{2}\s*\)|\.\s*(19|20)\d{2}\b/i);
  out.journal = cut((venueEnd > 0 ? rest.slice(0, venueEnd) : rest.split(/[.;]\s/)[0]).replace(/[\s,.;:]+$/, '').replace(/^["']|["']$/g, ''), 300);
  const vol = rest.match(/\bvol(?:ume)?\.?\s*(\d+[A-Za-z]?)/i) || rest.match(/,\s*(\d{1,4})\s*\(\s*\d{1,4}\s*\)/);
  if (vol) out.volume = vol[1];
  const iss = rest.match(/\b(?:no|issue|iss)\.?\s*(\d{1,4})/i) || rest.match(/,\s*\d{1,4}\s*\(\s*(\d{1,4})\s*\)/);
  if (iss) out.issue = iss[1];
  const pg = rest.match(/\bpp?\.?\s*(\d+\s*[-–]+\s*\d+|\d+)/i) || rest.match(/\)\s*,\s*(\d+\s*[-–]+\s*\d+)/) || rest.match(/,\s*(\d{1,5}\s*[-–]+\s*\d{1,5})\s*[.,]?\s*$/);
  if (pg) out.pages = pg[1].replace(/\s*[-–]+\s*/, '–');
  const pub = s.match(PUBLISHER_RE);
  if (pub) out.publisher = pub[1];
  out.type = PUB_KIND(`${out.journal} ${rest}`) || typeHint || PUB_KIND(s) || 'journal-article';
  if (typeHint && typeHint !== 'journal-article' && out.type === 'journal-article') out.type = typeHint;
  out.is_peer_reviewed = ['journal-article', 'conference-paper', 'book-chapter'].includes(out.type) && !out.is_ongoing;
  out.title = cut(out.title.replace(/^["']|["']$/g, '').trim(), 400);
  return out;
}
function splitPublications(lines) {
  const marked = lines.filter((l) => l.num || l.bullet).length;
  const out = [];
  let cur = '';
  const flush = () => {
    if (cur.trim().length > 15) out.push(cur.trim());
    cur = '';
  };
  if (marked >= Math.max(2, lines.length * 0.25)) {
    for (const l of lines) {
      if (l.num || l.bullet) flush();
      cur += ` ${l.text}`;
    }
    flush();
    return out;
  }
  const gaps = lines.filter((l) => l.gap > 0.6).length;
  for (const [i, l] of lines.entries()) {
    const prev = lines[i - 1];
    const newEntry = i > 0 && (gaps >= 2 ? l.gap > 0.6 : /([.]|\d{4}[.)]?|\d+[-–]\d+\.?)$/.test(prev.text) && /^[A-Z"]/.test(l.text) && (looksLikeAuthors(l.text.split('.')[0]) || /^"/.test(l.text)));
    if (newEntry) flush();
    cur += ` ${l.text}`;
  }
  flush();
  return out;
}
const pubTypeFromHeading = (title) => {
  const t = String(title).toLowerCase();
  if (/conference|proceeding/.test(t)) return 'conference-paper';
  if (/chapter/.test(t)) return 'book-chapter';
  if (/\bbooks?\b/.test(t)) return 'book';
  if (/journal|article/.test(t)) return 'journal-article';
  if (/thes(is|es)/.test(t)) return 'thesis';
  if (/preprint|under review|submitted|manuscript/.test(t)) return 'preprint';
  return '';
};

/* ================================================================== lists */
const LEVELS = [[/native|mother\s*tongue|first language/i, 'Native'], [/fluent|proficient|advanced|bilingual|\bc[12]\b|excellent|full professional/i, 'Fluent'], [/professional|working|business/i, 'Professional'], [/intermediate|conversational|good|\bb[12]\b|moderate/i, 'Intermediate'], [/basic|elementary|beginner|\ba[12]\b|limited|fair/i, 'Basic']];
function parseLanguages(lines) {
  const out = [];
  const text = lines.map((l) => l.parts.join(', ')).join(', ');
  for (const chunk of text.split(/,(?![^(]*\))|;|\s•\s/)) {
    const c = chunk.trim();
    const name = c.match(/^([A-Z][a-zA-Z]+(?:\s[A-Z][a-z]+)?)/);
    if (!name || name[1].length > 30 || /^(Read|Write|Speak|Listening|Reading|Writing|Speaking|Proficiency|Level|IELTS|TOEFL)$/i.test(name[1])) continue;
    const lv = LEVELS.find(([re]) => re.test(c));
    let level = lv ? lv[1] : '';
    const ielts = c.match(/ielts[^\d]*(\d(?:\.\d)?)/i);
    if (!level && ielts) level = Number(ielts[1]) >= 7 ? 'Fluent' : 'Professional';
    if (!out.some((x) => x.name.toLowerCase() === name[1].toLowerCase())) out.push({ name: name[1], level });
  }
  return out.slice(0, 15);
}
const SKILL_SPLIT = /\s*(?:[,;|•·]|\s{2,}|\s\/\s)\s*/;
function parseSkills(lines, sectionTitle) {
  const groups = [];
  const base = /^(skills?|technical skills?|key skills|core skills|skill set|competencies|core competencies|technical expertise|technical proficiency|skills and (expertise|competencies))$/i.test(sectionTitle) ? 'Skills' : sentence(sectionTitle) || 'Skills';
  const add = (name, text) => {
    const items = String(text).split(SKILL_SPLIT).map((x) => x.replace(/^(and|&)\s+/i, '').replace(/[.]$/, '').trim()).filter((x) => x.length >= 1 && x.length <= 60 && x.split(' ').length <= 6);
    if (!items.length) return;
    const g = groups.find((x) => x.group.toLowerCase() === name.toLowerCase());
    if (g) g.items.push(...items.filter((i) => !g.items.some((y) => y.toLowerCase() === i.toLowerCase())));
    else groups.push({ group: cut(name, 40), items });
  };
  for (const l of lines) {
    const t = l.parts.join(', ');
    const m = t.match(/^([A-Za-z][\w &/+.-]{1,40}?)\s*[:–]\s+(.+)$/);
    if (m && !m[1].includes(',')) add(sentence(m[1]), m[2]);
    else if (l.parts.length === 2 && l.parts[0].split(' ').length <= 4 && !SKILL_SPLIT.test(l.parts[0])) add(sentence(l.parts[0]), l.parts[1]);
    else add(base, t);
  }
  groups.forEach((g) => { g.items = g.items.slice(0, 40); });
  return groups.slice(0, 40);
}
function listValues(lines, max, itemMax) {
  return [...new Set(lines.flatMap((l) => l.parts.join(', ').split(/\s*[,;•|]\s*/)).map((x) => x.replace(/[.]$/, '').trim()).filter((x) => x.length >= 2 && x.length <= itemMax))].slice(0, max);
}
const LEVEL_OF_AWARD = (t) => (/international|world|global|ieee|asia|asian/i.test(t) ? 'International' : /national|bangladesh|government|prime minister|president/i.test(t) ? 'National' : /regional|divisional|district/i.test(t) ? 'Regional' : /universit|institution|department|faculty|dean|vice[- ]chancellor|college|school/i.test(t) ? 'Institutional' : '');
function toAward(text) {
  const years = String(text).match(YEAR_G) || [];
  const year = years.length ? years[years.length - 1] : '';
  const t = String(text).replace(new RegExp(`\\(?\\b${YR}\\b\\)?`, 'g'), ' ').replace(/\s+/g, ' ').replace(/[\s,–|-]+$/, '').trim();
  const ps = t.split(/\s*(?:\||,\s+|\s+–\s+|\s+-\s+|\bby\b|\bfrom\b|\bawarded by\b|\bgiven by\b)\s*/i).map((x) => x.trim()).filter(Boolean);
  const title = ps.shift() || t;
  const oi = ps.findIndex((p) => ORG_RE.test(p) || /ieee|acm|ministry|government|universit/i.test(p));
  const organization = oi >= 0 ? ps.splice(oi, 1)[0] : ps.length ? ps.shift() : '';
  return { title: cut(title, 200), organization: cut(organization, 200), year: String(year), level: LEVEL_OF_AWARD(text), description: cut(ps.join(', '), 1000) };
}
const TRAINING_TYPE = (t) => (/workshop/i.test(t) ? 'Workshop' : /bootcamp/i.test(t) ? 'Bootcamp' : /seminar|webinar/i.test(t) ? 'Seminar' : /summer school|winter school/i.test(t) ? 'Summer school' : /coursera|edx|udemy|udacity|online|mooc|linkedin learning|datacamp/i.test(t) ? 'Online course' : /short course/i.test(t) ? 'Short course' : /training/i.test(t) ? 'Training' : '');
function toTraining(text) {
  const years = String(text).match(YEAR_G) || [];
  const dur = String(text).match(/\b\d+\s*(?:hours?|hrs?|days?|weeks?|months?)\b/i);
  let t = String(text).replace(new RegExp(`\\(?\\b${YR}\\b\\)?`, 'g'), ' ');
  if (dur) t = t.replace(dur[0], ' ');
  const ps = t.replace(/[()]/g, ' ').split(/\s*(?:\||,\s+|\s+–\s+|\s+-\s+|\bby\b|\bfrom\b|\borgani[sz]ed by\b|\boffered by\b|\bat\b(?=\s+[A-Z]))\s*/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 1);
  return { title: cut(ps.shift() || t.trim(), 200), provider: cut(ps.join(', '), 200), type: TRAINING_TYPE(text), year: years.length ? years[years.length - 1] : '', duration: dur ? dur[0] : '' };
}
function toCustomItem(lines) {
  const all = lines.map(lineText).join(' | ');
  const range = findRange(all);
  const date = range ? range.text : (all.match(ANY_DATE) || [''])[0];
  const head = lines.filter((l) => !isDetail(l)).map(lineText).join(' | ').replace(date || '\u0000', ' ').replace(/\(\s*\)/g, ' ');
  const ps = pieces(head);
  const title = ps.shift() || lines[0].text;
  const link = (all.match(URL_RE) || [''])[0];
  return { title: cut(title, 200), subtitle: cut(ps.join(', '), 200), date: cut(date, 40), description: cut(lines.filter(isDetail).map((l) => l.text).join('\n'), 1500), link: link ? withHttps(link) : '' };
}

/* ================================================================== teaching */
const SUP_LEVELS = [[/ph\.?\s?d/i, 'PhD'], [/post-?doc/i, 'Postdoc'], [/m\.?\s?sc|master|m\.?\s?s\b|m\.?\s?eng|mphil/i, 'MSc / masters'], [/b\.?\s?sc|bachelor|undergrad|b\.?\s?s\b|final year|b\.?\s?eng/i, 'BSc / undergraduate']];
function parseTeaching(lines) {
  const subjects = [];
  for (const it of splitItems(lines)) {
    const t = it.text.replace(/\s*\|\s*/g, ', ');
    const code = t.match(/\b([A-Z]{2,5}\s?-?\d{3,4}[A-Z]?)\b/);
    let title = t.replace(code ? code[0] : '\u0000', '').replace(/^[\s:–,-]+|[\s:–,-]+$/g, '').replace(/\((undergraduate|postgraduate|graduate|ug|pg)\)/i, '').trim();
    title = title.split(/,\s+(?=(?:at|for)\s)/)[0];
    if (!title || title.length > 160) continue;
    const level = /undergrad|b\.?sc|bachelor|\bug\b/i.test(t) ? 'Undergraduate' : /postgrad|graduate|m\.?sc|master|\bpg\b|ph\.?d/i.test(t) ? 'Postgraduate' : /diploma/i.test(t) ? 'Diploma' : '';
    subjects.push({ title: cut(title, 160), code: code ? code[1] : '', level });
  }
  return subjects.slice(0, 60);
}
function parseSupervision(lines) {
  const out = [];
  for (const l of lines) {
    const lv = SUP_LEVELS.find(([re]) => re.test(l.text));
    if (!lv) continue;
    const t = l.text;
    const done = t.match(/(\d{1,4})\s*(?:\+\s*)?(?:students?\s*)?(?:completed|graduated|supervised|finished|awarded)/i) || t.match(/(?:completed|graduated|supervised)\s*[:–-]?\s*(\d{1,4})/i);
    const ongoing = t.match(/(\d{1,4})\s*(?:students?\s*)?(?:ongoing|current|in progress|running)/i) || t.match(/(?:ongoing|current|in progress)\s*[:–-]?\s*(\d{1,4})/i);
    const first = t.match(/\b(\d{1,4})\b/);
    const completed = done ? Number(done[1]) : !ongoing && first && !new RegExp(YR).test(first[1]) ? Number(first[1]) : 0;
    if (!completed && !ongoing) continue;
    const row = out.find((x) => x.level === lv[1]);
    if (row) {
      row.completed += completed;
      row.ongoing += ongoing ? Number(ongoing[1]) : 0;
    } else out.push({ level: lv[1], completed, ongoing: ongoing ? Number(ongoing[1]) : 0 });
  }
  return out;
}

/* ================================================================== the header: name and contact details */
const NOT_NAME = /^(curriculum vitae|resume|résumé|cv|bio[- ]?data|biodata|personal|profile|contact)$/i;
function isNameLike(text) {
  const t = text.replace(/,?\s*(ph\.?\s?d\.?|m\.?\s?sc\.?|b\.?\s?sc\.?|mba|p\.?\s?eng\.?)$/i, '').trim();
  if (t.length < 4 || t.length > 60 || /[\d@:|/]/.test(t) || NOT_NAME.test(t) || ALIAS.has(normHead(t))) return false;
  const words = t.replace(HONORIFIC_RE, '').split(/\s+/);
  if (words.length < 2 || words.length > 6) return false;
  if (ORG_RE.test(t) || /\b(professor|lecturer|engineer|developer|manager|researcher|scientist|student|assistant|associate)\b/i.test(t)) return false;
  return words.every((w) => /^[\p{Lu}][\p{L}'’.-]*$/u.test(w) || /^(al|bin|binti|de|van|von|da|el|ibn|ul|uz)$/i.test(w));
}
function parseHeader(lines, all) {
  const P = {};
  const top = lines.slice(0, 14);
  const text = all.map((l) => l.text).join('\n');
  const topText = top.map((l) => l.text).join('\n');
  // name: the biggest name-like line near the top
  const cands = top.slice(0, 8).filter((l) => isNameLike(l.text));
  const nameLine = cands.sort((a, b) => b.size - a.size)[0] || all.slice(0, 6).find((l) => isNameLike(l.text));
  if (nameLine) {
    let n = nameLine.text.replace(/,?\s*(ph\.?\s?d\.?|m\.?\s?sc\.?|b\.?\s?sc\.?|mba|p\.?\s?eng\.?)$/i, '').trim();
    const hon = n.match(HONORIFIC_RE);
    if (hon) {
      const h = hon[1].toLowerCase();
      P.title = { dr: 'Dr', prof: 'Prof', professor: 'Prof', engr: 'Engr', eng: 'Engr', mr: 'Mr', mrs: 'Mrs', ms: 'Ms', miss: 'Miss', mx: 'Mx' }[h] || '';
      n = n.replace(HONORIFIC_RE, '');
    }
    const words = n.split(/\s+/).map((w) => (w === w.toUpperCase() && w.length > 2 ? w.charAt(0) + w.slice(1).toLowerCase() : w));
    P.last_name = words.length > 1 ? words.pop() : '';
    P.first_name = words.join(' ');
  }
  // headline: the line after the name, when it is a job title
  const ni = nameLine ? lines.indexOf(nameLine) : -1;
  const isContact = (t) => EMAIL_RE.test(t) || /\d{6,}|\d{3,}[\s-]\d{3,}/.test(t) || /linkedin|github|orcid|scholar|https?:|www\./i.test(t);
  const headline = [];
  for (const l of ni >= 0 ? lines.slice(ni + 1, ni + 3) : []) {
    if (isContact(l.text) || l.text.length > 160 || !(TITLE_RE.test(l.text) || ORG_RE.test(l.text) || INST_RE.test(l.text))) break;
    headline.push(l.text);
  }
  if (headline.length) {
    const ps = pieces(headline.join(' | '));
    const t = takeTitleAndOrg(ps);
    if (t.position) P.designation = cut(t.position, 120);
    if (t.department) P.department = cut(t.department, 160);
    if (t.institution) P.institution = cut(t.institution, 200);
    const place = ps.find((p) => isPlaceText(p) || (/^\p{Lu}[\p{L}.'-]+(?: \p{Lu}[\p{L}.'-]+)?$/u.test(p) && !isOrg(p) && !isTitle(p)));
    if (place) P.location = cut(place, 120);
    const whole = headline[0].replace(/\s*\|\s*/g, ', ');
    if (whole.length > (P.designation || '').length + 3) P.professional_title = cut(whole, 200);
  }
  const email = topText.match(EMAIL_RE) || text.match(EMAIL_RE);
  if (email) P.email = email[0].replace(/\.$/, '');
  const phoneSrc = top.map((l) => l.text).concat(all.filter((l) => /phone|mobile|cell|tel|contact|whatsapp/i.test(l.text)).map((l) => l.text)).join('\n');
  for (const m of phoneSrc.matchAll(PHONE_RE)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 15 && !RANGE_RE.test(m[0]) && !/^(19|20)\d{2}\D+(19|20)\d{2}$/.test(m[0].trim())) {
      P.phone = m[0].replace(/^\((\+?\d{1,4})\)\s*/, '$1 ').replace(/^\((?=\d)/, '').replace(/[^\d+()\s.-]/g, '').trim().slice(0, 30);
      break;
    }
  }
  for (const [key, re] of LINK_RES) {
    const m = text.match(re);
    if (m) P[key] = withHttps(m[0]);
  }
  const orcid = text.match(/orcid[^\d]{0,30}(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i) || text.match(/orcid\.org\/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
  if (orcid) P.orcid_id = orcid[1];
  const known = new Set(LINK_RES.map(([k]) => P[k]).filter(Boolean).map((u) => u.toLowerCase()));
  for (const m of topText.match(URL_RE) || []) {
    const u = withHttps(m);
    if (!LINK_RES.some(([, re]) => re.test(u)) && !/orcid\.org|doi\.org|mailto:/i.test(u) && !known.has(u.toLowerCase()) && !EMAIL_RE.test(m)) {
      P.website_url = u;
      break;
    }
  }
  // location: a "City, Country" line or piece near the top
  for (const l of top) {
    if (l === nameLine) continue;
    const place = l.parts.flatMap((p) => p.split(/\s*[|•·]\s*/)).find((p) => isPlaceText(p) && !EMAIL_RE.test(p));
    if (place) {
      P.location = cut(place.replace(/^(address|location|city)\s*[:–-]\s*/i, ''), 120);
      break;
    }
  }
  const nat = text.match(/nationality\s*[:–-]\s*([A-Za-z ]{3,40})/i);
  if (nat) P.nationality = cut(nat[1].trim().split(/\s{2,}|\s(?=[A-Z][a-z]+\s*:)/)[0], 60);
  return P;
}

/* ================================================================== the whole CV */
/** Sorts CV lines into profile sections. */
export function parseCv(input) {
  const lines = (Array.isArray(input) ? input : linesFromText(String(input))).filter((l) => l.text);
  const sections = [];
  let cur = { key: 'header', title: '', lines: [] };
  let seen = false;
  for (const l of lines) {
    const h = headingOf(l, seen);
    if (h?.inline && cur.key === 'skills') {
      cur.lines.push(l);
      continue;
    }
    if (h?.inline) {
      sections.push({ key: h.key, title: h.title, lines: [makeLine([h.inline], { gap: 0 })] });
      continue;
    }
    if (h) {
      sections.push(cur);
      cur = { key: h.key, title: h.title, lines: [] };
      seen = true;
      continue;
    }
    cur.lines.push(l);
  }
  sections.push(cur);

  const R = {
    profile: {}, education: [], experience: [], publications: [], skills: [], languages: [], achievements: [], trainings: [], certifications: [],
    teaching: { subjects: [], supervision: [] }, custom_sections: [], industry_applications: [], sections: [], type: 'member',
  };
  const header = sections.find((s) => s.key === 'header');
  Object.assign(R.profile, parseHeader(header?.lines.length ? header.lines : lines.slice(0, 12), lines));
  const custom = (title, items) => {
    const list = items.filter((x) => x.title);
    if (!list.length) return;
    const existing = R.custom_sections.find((c) => c.title.toLowerCase() === title.toLowerCase());
    if (existing) existing.items.push(...list);
    else R.custom_sections.push({ title: cut(title, 80), items: list.slice(0, 50) });
  };
  for (const s of sections) {
    if (!s.lines.length || s.key === 'header') continue;
    R.sections.push(s.title || s.key);
    const L = s.lines;
    switch (s.key) {
      case 'summary': {
        const paras = [];
        for (const l of L) {
          if (!paras.length || l.gap > 0.8) paras.push(l.text.replace(/\s*\|\s*/g, ' '));
          else paras[paras.length - 1] += ` ${l.text.replace(/\s*\|\s*/g, ' ')}`;
        }
        R.profile.bio = cut([R.profile.bio, ...paras].filter(Boolean).join('\n\n'), 5000);
        break;
      }
      case 'interests':
        R.profile.research_interests = [...new Set([...(R.profile.research_interests || []), ...listValues(L, 20, 80)])].slice(0, 20);
        break;
      case 'education':
      {
        const dateLine = (l) => ANY_DATE.test(lineText(l));
        const nDeg = L.filter(isDegreeLine).length;
        const anchor = nDeg && nDeg >= L.filter(dateLine).length * 0.6 ? isDegreeLine : dateLine;
        R.education.push(...splitEntries(L, anchor).map(toDegree).filter((e) => e.degree || e.institution));
      }
        break;
      case 'experience':
        R.experience.push(...splitEntries(L, (l) => !!findRange(lineText(l))).map(toJob).filter((j) => j.position));
        break;
      case 'teaching':
        R.teaching.subjects.push(...parseTeaching(L));
        break;
      case 'supervision':
        R.teaching.supervision.push(...parseSupervision(L));
        break;
      case 'publications': {
        const hint = pubTypeFromHeading(s.title);
        R.publications.push(...splitPublications(L).map((t) => parsePublication(t, hint)).filter((p) => p.title && p.title.length >= 8));
        break;
      }
      case 'skills':
        for (const g of parseSkills(L, s.title)) {
          const ex = R.skills.find((x) => x.group.toLowerCase() === g.group.toLowerCase());
          if (ex) ex.items.push(...g.items.filter((i) => !ex.items.includes(i)));
          else R.skills.push(g);
        }
        break;
      case 'languages':
        R.languages.push(...parseLanguages(L).filter((x) => !R.languages.some((y) => y.name === x.name)));
        break;
      case 'awards':
        R.achievements.push(...splitItems(L).map((it) => toAward(it.text)).filter((a) => a.title.length > 2));
        break;
      case 'training':
        R.trainings.push(...splitItems(L).map((it) => toTraining(it.text)).filter((a) => a.title.length > 2));
        break;
      case 'certifications':
      case 'memberships':
        R.certifications.push(...splitItems(L).map((it) => cut(it.text.replace(/\s*\|\s*/g, ', '), 200)).filter((x) => x.length > 2));
        break;
      case 'projects':
      case 'grants':
      case 'patents':
      case 'talks':
      case 'service':
      case 'volunteer':
      case 'other': {
        const dated = L.filter((l) => ANY_DATE.test(l.text)).length;
        const oneEach = L.filter((l) => l.bullet || l.num).length >= L.length * 0.6 || (dated >= 2 && dated >= L.length * 0.6);
        const entries = oneEach ? splitItems(L).map((it) => [makeLine(it.parts)]) : dated >= 2 ? splitEntries(L, (l) => ANY_DATE.test(lineText(l))) : splitLoose(L);
        custom(s.key === 'other' ? s.title : CUSTOM_TITLES[s.key], entries.map(toCustomItem));
        break;
      }
      case 'personal': {
        const extra = parseHeader(L, L);
        for (const k of ['email', 'phone', 'location', 'nationality', 'website_url', 'linkedin_url']) if (extra[k] && !R.profile[k]) R.profile[k] = extra[k];
        break;
      }
      default:
        break; // references and hobbies are left out on purpose
    }
  }
  // Current position from the jobs, when the top of the CV did not say.
  const now = R.experience.find((e) => e.is_current) || null;
  if (now) {
    R.profile.designation ||= cut(now.position, 120);
    R.profile.institution ||= now.institution;
    R.profile.department ||= now.department;
    if (!R.profile.location && now.country) R.profile.location = [now.city, now.country].filter(Boolean).join(', ');
  }
  R.certifications = [...new Set(R.certifications)].slice(0, 40);
  R.type = guessType(R);
  return R;
}

function guessType(R) {
  const cur = R.experience.find((e) => e.is_current) || R.experience[0];
  const title = `${cur?.position || ''} ${R.profile.designation || ''}`;
  if (/professor|lecturer|teacher|instructor|faculty member/i.test(title)) return 'academic';
  if (/\bstudent\b|undergraduate/i.test(title) || (R.education[0]?.is_current && !R.experience.some((e) => e.is_current))) return 'member'; // students go in Members
  if (/research|scientist|post-?doc/i.test(title) || R.publications.length >= 5) return 'researcher';
  if (cur && (cur.sector === 'industry' || /engineer|developer|manager|consultant|analyst|designer|architect|executive|director|officer/i.test(title))) return 'industry';
  return R.publications.length ? 'researcher' : 'member';
}

/** How much was found, for the summary line. */
export function cvCounts(R) {
  return {
    education: R.education.length,
    experience: R.experience.length,
    publications: R.publications.length,
    skills: R.skills.reduce((n, g) => n + g.items.length, 0),
    languages: R.languages.length,
    achievements: R.achievements.length,
    trainings: R.trainings.length + R.certifications.length,
    teaching: R.teaching.subjects.length + R.teaching.supervision.length,
    custom: R.custom_sections.reduce((n, s) => n + s.items.length, 0),
    details: Object.values(R.profile).filter((v) => (Array.isArray(v) ? v.length : !!v)).length,
  };
}
