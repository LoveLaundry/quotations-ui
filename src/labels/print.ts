import type { LabelSettings } from './types';

export function printCss(st: LabelSettings): string {
  return `
@page { size: ${st.widthMm}mm ${st.heightMm}mm; margin: 0; }
@media print {
  html, body { margin: 0; padding: 0; background: #fff; }
  body > *:not(.label-print-root) { display: none; }
  .label-print-root { display: block; }
  .label-page { width: ${st.widthMm}mm; height: ${st.heightMm}mm; overflow: hidden; break-after: page; break-inside: avoid; page-break-inside: avoid; }
  .label-page:last-child { break-after: auto; }
  .label-page svg { display: block; width: 100%; height: 100%; }
  * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;
}

export async function printLabels(svgs: string[], st: LabelSettings): Promise<void> {
  const style = document.createElement('style'); style.id = 'label-print-css'; style.textContent = printCss(st);
  const root = document.createElement('div'); root.className = 'label-print-root';
  root.innerHTML = svgs.map((s) => `<div class="label-page">${s}</div>`).join('');
  document.head.appendChild(style); document.body.appendChild(root);
  try {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.print();
  } finally { root.remove(); style.remove(); }
}
