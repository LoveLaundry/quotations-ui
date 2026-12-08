import { DESIGNS, REF_W, EMBLEM_ASPECT, MIN_MODULE_DOTS, SIDE_MARGIN, HOTEL_NAME_EXTRA_H, type DesignSpec } from './designs';
import { LabelFitError, type LabelSettings, type TextMeasurer } from './types';

export interface Layout {
  s: number;
  w: number; h: number; spec: DesignSpec;
  n: number; mod: number; qrX: number; qrY: number; qrSize: number; quiet: number;
  lockup: { x: number; cy: number; embW: number; embH: number; fs: number; textX: number };
  uid: { baseline: number; fs: number };
  hotelName?: { baseline: number; fs: number };
  moduleDots: number;
  extraHotelNameH: number;
}

export function computeLayout(st: LabelSettings, n: number, uid: string, measure: TextMeasurer, hotelName = ''): Layout {
  const s = st.widthMm / REF_W;
  const w = REF_W;
  const h = st.heightMm / s;
  const spec = DESIGNS[st.design];
  const q = Math.max(2, st.quietModules);
  const extraHotelNameH = hotelName.trim() ? HOTEL_NAME_EXTRA_H : 0;

  const zoneTop = spec.headerBottom;
  const zoneBottom = h - spec.footerH - extraHotelNameH;
  const avail = zoneBottom - zoneTop;
  if (avail <= 0) throw new LabelFitError('Label is too short for content.');
  const rawMod = Math.min(avail / (n + 2 * q), (w - 2 * SIDE_MARGIN) / (n + 2 * q));

  const dpmm = st.dpi / 25.4;
  const dots = Math.floor(rawMod * s * dpmm + 1e-9);
  if (dots < MIN_MODULE_DOTS) {
    throw new LabelFitError(
      `This label is too small for a QR this dense: modules would be ${dots} dots at ${st.dpi} dpi (minimum ${MIN_MODULE_DOTS}). Use a larger label or a shorter payload.`);
  }
  const mod = dots / dpmm / s;
  const qrSize = n * mod;
  const qrX = (w - qrSize) / 2;
  const qrY = zoneTop + (avail - qrSize) / 2;

  const embH = st.showLogo ? spec.lockupEmbH : 0;
  const embW = st.showLogo ? embH * EMBLEM_ASPECT : 0;
  const gap = st.showLogo ? 2.0 : 0;
  let fs = 5.0;
  while (embW + gap + measure.width(st.brandName, 'brand', fs) > spec.lockupMaxW) {
    fs = Math.round((fs - 0.1) * 10) / 10;
    if (fs < 3.0) throw new LabelFitError('Brand name is too long for this label.');
  }
  const total = embW + gap + measure.width(st.brandName, 'brand', fs);
  const lx = (w - total) / 2;

  let ufs = spec.uidFs;
  while (measure.width(uid, 'uid', ufs) > spec.uidMaxW) {
    ufs = Math.round((ufs - 0.1) * 10) / 10;
    if (ufs < 2.6) throw new LabelFitError(`UID "${uid}" is too long for this label.`);
  }

  const uidMaxW = Math.max(24, spec.uidMaxW - extraHotelNameH); // no-op safe; UID already checked separately
  void uidMaxW;

  let hotelLayout: Layout['hotelName'];
  if (extraHotelNameH) {
    let hfs = 3.2;
    const hotelMaxW = Math.max(24, spec.uidMaxW);
    while (measure.width(hotelName.trim(), 'brand', hfs) > hotelMaxW) {
      hfs = Math.round((hfs - 0.1) * 10) / 10;
      if (hfs < 2.2) throw new LabelFitError(`Hotel name "${hotelName}" is too long for this label.`);
    }
    hotelLayout = { baseline: 0, fs: hfs }; // baseline set after uid
  }

  const centerFromBottom = spec.uidCyFromBottom;
  const shift = extraHotelNameH ? extraHotelNameH * 0.38 : 0;
  const uidBaseline = h - centerFromBottom + 0.37 * ufs - shift;
  if (hotelLayout) {
    hotelLayout.baseline = h - centerFromBottom + shift + hotelLayout.fs * 0.35;
  }

  return {
    s, w, h, spec, n, mod, qrX, qrY, qrSize, quiet: q,
    lockup: { x: lx, cy: spec.lockupCy, embW, embH, fs, textX: lx + embW + gap },
    uid: { baseline: uidBaseline, fs: ufs },
    hotelName: hotelLayout,
    moduleDots: dots,
    extraHotelNameH,
  };
}
