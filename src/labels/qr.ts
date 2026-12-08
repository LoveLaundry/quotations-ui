import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';

/** Reuse existing qrcode.react (Project Nayuki) generator; extract matrix; render one crisp path. */
export function qrMatrix(payload: string, ecc: 'M' | 'Q'): boolean[][] {
  const markup = renderToStaticMarkup(createElement(QRCodeSVG, { value: payload, level: ecc, includeMargin: false }));
  const viewBox = markup.match(/viewBox="0 0 (\d+) \1"/);
  const n = viewBox ? Number(viewBox[1]) : Number(markup.match(/viewBox="0 0 (\d+) \d+"/)?.[1] ?? 0);
  if (!n) throw new Error('Unable to read QR matrix');
  const rows = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  const black = markup.match(/<path fill="#000000" d="([^"]+)"/)?.[1] ?? '';
  const run = /M([\d.]+)[ ,]([\d.]+)\s*h([\d.]+)v1H[\d.]+z/gi;
  let match: RegExpExecArray | null;
  while ((match = run.exec(black))) {
    const x = Math.round(Number(match[1]));
    const y = Math.round(Number(match[2]));
    const width = Math.round(Number(match[3]));
    for (let dx = 0; dx < width; dx++) {
      if (rows[y]?.[x + dx] !== undefined) rows[y][x + dx] = true;
    }
  }
  return rows;
}

const f = (v: number) => +v.toFixed(4);

export function qrPath(m: boolean[][], x0: number, y0: number, mod: number): string {
  const d: string[] = [];
  m.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (!row[c]) { c++; continue; }
      const start = c;
      while (c < row.length && row[c]) c++;
      const width = (c - start) * mod;
      d.push(`M${f(x0 + start * mod)} ${f(y0 + r * mod)}h${f(width)}v${f(mod)}h${f(-width)}z`);
    }
  });
  return d.join('');
}
