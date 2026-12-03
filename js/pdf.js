// WinAnsi PDF using the base Helvetica fonts, so Spanish accents print without embedding a font.
// Widths are the Adobe AFM values indexed by WinAnsi byte.

const REGULAR = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 278, 278, 355,
  556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667,
  778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556,
  556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
  0, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333, 333, 350, 556,
  1000, 333, 1000, 500, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333,
  737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667,
  667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722,
  722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
];

const BOLD = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 278, 333, 474,
  556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667,
  778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611,
  611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
  0, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500, 500, 350, 556,
  1000, 333, 1000, 556, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333,
  737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722,
  722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722,
  722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611,
  611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556,
];

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 64;
const MARGIN_TOP = 68;
const MARGIN_BOTTOM = 60;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const INK = [0.12, 0.09, 0.07];
const GOLD = [0.5, 0.34, 0.1];
const MUTED = [0.4, 0.36, 0.33];
const RULE = [0.72, 0.55, 0.28];

const SPECIAL = new Map([
  [0x20ac, 0x80],
  [0x201a, 0x82],
  [0x0192, 0x83],
  [0x201e, 0x84],
  [0x2026, 0x85],
  [0x2020, 0x86],
  [0x2021, 0x87],
  [0x02c6, 0x88],
  [0x2030, 0x89],
  [0x0160, 0x8a],
  [0x2039, 0x8b],
  [0x0152, 0x8c],
  [0x017d, 0x8e],
  [0x2018, 0x91],
  [0x2019, 0x92],
  [0x201c, 0x93],
  [0x201d, 0x94],
  [0x2022, 0x95],
  [0x2013, 0x96],
  [0x2014, 0x97],
  [0x2010, 0x2d],
  [0x2011, 0x2d],
  [0x2212, 0x2d],
  [0x02dc, 0x98],
  [0x2122, 0x99],
  [0x0161, 0x9a],
  [0x203a, 0x9b],
  [0x0153, 0x9c],
  [0x017e, 0x9e],
  [0x0178, 0x9f],
]);

function winAnsiByte(code) {
  if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) return code;
  return SPECIAL.get(code) ?? 0x3f;
}

function encode(text) {
  const bytes = [];
  for (const char of text) bytes.push(winAnsiByte(char.codePointAt(0)));
  return bytes;
}

function pdfLiteral(bytes) {
  let out = "(";
  for (const byte of bytes) {
    if (byte === 0x5c || byte === 0x28 || byte === 0x29) out += `\\${String.fromCharCode(byte)}`;
    else if (byte < 0x20 || byte > 0x7e) out += `\\${byte.toString(8).padStart(3, "0")}`;
    else out += String.fromCharCode(byte);
  }
  return `${out})`;
}

function textWidth(bytes, size, bold) {
  const table = bold ? BOLD : REGULAR;
  let units = 0;
  for (const byte of bytes) units += table[byte] || 556;
  return (units / 1000) * size;
}

function splitWord(word, size, bold, maxWidth) {
  if (textWidth(encode(word), size, bold) <= maxWidth) return [word];
  const pieces = [];
  let current = "";
  for (const char of word) {
    const next = current + char;
    if (current && textWidth(encode(next), size, bold) > maxWidth) {
      pieces.push(current);
      current = char;
    } else {
      current = next;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

function wrapRuns(runs, size, maxWidth) {
  const tokens = [];
  for (const run of runs) {
    for (const part of run.text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        const bytes = encode(" ");
        tokens.push({ space: true, bold: !!run.bold, bytes, width: textWidth(bytes, size, !!run.bold) });
      } else {
        for (const piece of splitWord(part, size, !!run.bold, maxWidth)) {
          const bytes = encode(piece);
          tokens.push({ space: false, bold: !!run.bold, bytes, width: textWidth(bytes, size, !!run.bold) });
        }
      }
    }
  }

  const lines = [];
  let line = [];
  let width = 0;
  const flush = () => {
    if (line.length && line[line.length - 1].space) line.pop();
    if (line.length) lines.push(line);
    line = [];
    width = 0;
  };

  for (const token of tokens) {
    if (token.space) {
      if (!line.length) continue;
      line.push(token);
      width += token.width;
      continue;
    }
    if (line.length && width + token.width > maxWidth) flush();
    line.push(token);
    width += token.width;
  }
  flush();
  return lines;
}

function wrapText(text, size, bold, maxWidth) {
  return wrapRuns([{ text, bold }], size, maxWidth);
}

function fill(color) {
  return `${color.map((n) => n.toFixed(3)).join(" ")} rg`;
}

function drawText(font, size, color, x, y, bytes) {
  return `${fill(color)} BT /${font} ${size.toFixed(2)} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm ${pdfLiteral(bytes)} Tj ET`;
}

function layout(blocks) {
  const pages = [];
  let commands = [];
  let y = PAGE_H - MARGIN_TOP;
  const limit = CONTENT_W - 1;

  function newPage() {
    pages.push(commands.join("\n"));
    commands = [];
    y = PAGE_H - MARGIN_TOP;
  }

  function ensure(height) {
    if (y - height < MARGIN_BOTTOM && commands.length) newPage();
  }

  function drawLines(lines, size, leading, colorOf) {
    for (const line of lines) {
      ensure(leading);
      let x = MARGIN_X;
      for (const run of line) {
        commands.push(drawText(run.bold ? "F2" : "F1", size, colorOf(run), x, y, run.bytes));
        x += run.width;
      }
      y -= leading;
    }
  }

  for (const block of blocks) {
    if (block.type === "title") {
      drawLines(wrapText(block.text, 22, true, limit), 22, 28, () => GOLD);
      y -= 6;
    } else if (block.type === "meta") {
      drawLines(wrapText(block.text, 10, false, limit), 10, 14, () => MUTED);
      y -= 10;
      ensure(4);
      const rule = RULE.map((n) => n.toFixed(3)).join(" ");
      commands.push(
        `${rule} RG 0.8 w ${MARGIN_X.toFixed(2)} ${y.toFixed(2)} m ${(PAGE_W - MARGIN_X).toFixed(2)} ${y.toFixed(2)} l S`,
      );
      y -= 20;
    } else if (block.type === "heading" || block.type === "subheading") {
      const heading = block.type === "heading";
      const size = heading ? 12 : 11;
      const leading = heading ? 16 : 14;
      if (commands.length) y -= heading ? 16 : 12;
      ensure(leading + 32);
      drawLines(wrapText(block.text, size, true, limit), size, leading, () => (heading ? GOLD : INK));
      y -= heading ? 4 : 2;
    } else if (block.type === "pair") {
      const lines = wrapRuns(
        [
          { text: block.label, bold: true },
          { text: ` — ${block.value}`, bold: false },
        ],
        11,
        limit,
      );
      drawLines(lines, 11, 15, (run) => (run.bold ? GOLD : INK));
    } else if (block.type === "paragraph") {
      const chunks = block.text
        .split(/\n+/)
        .map((chunk) => chunk.trim())
        .filter(Boolean);
      if (commands.length) y -= 6;
      for (const chunk of chunks) {
        drawLines(wrapText(chunk, 11, false, limit), 11, 16, () => INK);
        y -= 4;
      }
    }
  }

  if (commands.length || !pages.length) pages.push(commands.join("\n"));
  return pages.map((body, index) => {
    const label = encode(`${index + 1} / ${pages.length}`);
    const size = 9;
    const width = textWidth(label, size, false);
    const footer = drawText("F1", size, MUTED, (PAGE_W - width) / 2, 34, label);
    return body ? `${body}\n${footer}` : footer;
  });
}

function ascii(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}

function concat(chunks) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function pdfDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  return `D:${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}${sign}${pad(Math.floor(abs / 60))}'${pad(abs % 60)}'`;
}

export function buildPdf(blocks, info = {}) {
  const streams = layout(blocks);
  const fontRegularId = 3;
  const fontBoldId = 4;
  const infoId = 5;
  const firstPageId = 6;
  const pageId = (index) => firstPageId + index * 2;
  const contentId = (index) => firstPageId + index * 2 + 1;
  const objectCount = contentId(streams.length - 1);

  const chunks = [];
  let offset = 0;
  const offsets = new Array(objectCount + 1).fill(0);

  function add(bytes) {
    chunks.push(bytes);
    offset += bytes.length;
  }

  function addObject(id, body) {
    offsets[id] = offset;
    add(ascii(`${id} 0 obj\n${body}\nendobj\n`));
  }

  add(ascii("%PDF-1.4\n"));
  add(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const kids = streams.map((_, index) => `${pageId(index)} 0 R`).join(" ");
  addObject(1, `<< /Type /Catalog /Pages 2 0 R >>`);
  addObject(2, `<< /Type /Pages /Kids [${kids}] /Count ${streams.length} >>`);
  addObject(fontRegularId, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`);
  addObject(fontBoldId, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`);
  addObject(
    infoId,
    `<< /Title ${pdfLiteral(encode(info.title || "Tarot reading"))} /CreationDate (${pdfDate(new Date())}) >>`,
  );

  streams.forEach((stream, index) => {
    const contents = stream.endsWith("\n") ? stream : `${stream}\n`;
    addObject(
      pageId(index),
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${contentId(index)} 0 R /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> >>`,
    );
    addObject(contentId(index), `<< /Length ${contents.length} >>\nstream\n${contents}endstream`);
  });

  const xrefAt = offset;
  let xref = `xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= objectCount; id += 1) xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  add(ascii(xref));
  add(
    ascii(
      `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`,
    ),
  );
  return concat(chunks);
}

export function downloadPdf(filename, blocks, info) {
  const blob = new Blob([buildPdf(blocks, info)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
