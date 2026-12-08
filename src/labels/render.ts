import { CORNER_R as R } from './designs';
import { computeLayout, type Layout } from './layout';
import { PRINT_INK as INK, PRINT_PAPER as PAPER } from './print-constants';
import { qrMatrix, qrPath } from './qr';
import { assertPrintableUid, type EmblemKey, type LabelItem, type LabelSettings, type TextMeasurer } from './types';

export const BRAND_FONT = "'LoveLaundryBrand','Poppins',Arial,sans-serif";
export const MONO_FONT = "'LoveLaundryMono','DejaVu Sans Mono',Consolas,monospace";

export interface RenderDeps {
  measure: TextMeasurer;
  emblems: Record<EmblemKey, string>;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = (v: number) => +v.toFixed(3);

export function renderLabel(st: LabelSettings, item: LabelItem, deps: RenderDeps): { svg: string; layout: Layout } {
  const uid = assertPrintableUid(item.uid);
  const hotelName = (item.hotelName ?? '').trim();
  const matrix = qrMatrix(item.payload ?? uid, st.errorCorrection);
  const L = computeLayout(st, matrix.length, uid, deps.measure, hotelName);
  const color = st.colorMode === 'color';
  const accent = color ? st.accentHex : INK;
  const { w: W, h: H, spec } = L;
  const out: string[] = [];
  const extra = L.extraHotelNameH;

  out.push(`<rect width="${W}" height="${f(H)}" fill="${PAPER}"/>`);

  if (st.design === 'band')
    out.push(`<path fill="${accent}" d="M0 ${R}a${R} ${R} 0 0 1 ${R}-${R}H${W - R}a${R} ${R} 0 0 1 ${R} ${R}V${spec.headerBottom}H0Z"/>`);
  if (st.design === 'bar')
    out.push(`<path fill="${accent}" d="M0 ${f(H - spec.footerH - extra)}H${W}V${f(H - R)}a${R} ${R} 0 0 1-${R} ${R}H${R}a${R} ${R} 0 0 1-${R}-${R}Z"/>`);
  if (st.design !== 'minimal')
    out.push(`<rect x="0.4" y="0.4" width="${f(W - 0.8)}" height="${f(H - 0.8)}" rx="${R}" fill="none" stroke="${accent}" stroke-width="0.45"/>`);
  if (st.design === 'minimal' && spec.rules)
    out.push(`<path d="M6 ${spec.rules.top}H${W - 6}M6 ${f(H - spec.rules.bottomFromBottom - extra)}H${W - 6}" fill="none" stroke="${accent}" stroke-width="0.3"/>`);
  if (st.design === 'band') {
    const pillH = 7 + extra;
    const pillY = H - L.spec.uidCyFromBottom - pillH / 2;
    out.push(`<rect x="7" y="${f(pillY)}" width="36" height="${f(pillH)}" rx="3.5" fill="none" stroke="${accent}" stroke-width="0.45"/>`);
  }

  const lk = L.lockup;
  const onDark = st.design === 'band';
  const nameFill = onDark ? PAPER : accent;
  const embKey: EmblemKey = onDark ? 'white' : color ? 'color' : 'black';
  if (st.showLogo)
    out.push(`<image href="${deps.emblems[embKey]}" x="${f(lk.x)}" y="${f(lk.cy - lk.embH / 2)}" width="${f(lk.embW)}" height="${f(lk.embH)}"/>`);
  out.push(`<text x="${f(lk.textX)}" y="${f(lk.cy + 0.34 * lk.fs)}" font-size="${f(lk.fs)}" font-weight="700" font-family="${BRAND_FONT}" fill="${nameFill}">${esc(st.brandName)}</text>`);

  out.push(`<path d="${qrPath(matrix, L.qrX, L.qrY, L.mod)}" fill="${INK}" shape-rendering="crispEdges"/>`);

  const uidFill = st.design === 'bar' ? PAPER : INK;
  out.push(`<text id="label-uid" x="${f(W / 2)}" y="${f(L.uid.baseline)}" text-anchor="middle" font-size="${f(L.uid.fs)}" font-weight="700" font-family="${MONO_FONT}" fill="${uidFill}">${esc(uid)}</text>`);

  if (hotelName && L.hotelName) {
    out.push(`<text id="label-hotel-name" x="${f(W / 2)}" y="${f(L.hotelName.baseline)}" text-anchor="middle" font-size="${f(L.hotelName.fs)}" font-weight="700" font-family="${BRAND_FONT}" fill="${uidFill}">${esc(hotelName)}</text>`);
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${f(H)}" width="${st.widthMm}mm" height="${st.heightMm}mm" role="img" aria-label="${esc(st.brandName)} label ${esc(uid)}">` +
    out.join('') + `</svg>`;
  return { svg, layout: L };
}
