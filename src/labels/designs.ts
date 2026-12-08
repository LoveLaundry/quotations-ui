import type { LabelDesign } from './types';

export const REF_W = 50;
export const EMBLEM_ASPECT = 335 / 314;
export const MIN_MODULE_DOTS = 3;
export const SIDE_MARGIN = 3;
export const CORNER_R = 3;

export interface DesignSpec {
  headerBottom: number;
  footerH: number;
  lockupCy: number;
  lockupEmbH: number;
  lockupMaxW: number;
  uidCyFromBottom: number;
  uidFs: number;
  uidMaxW: number;
  rules?: { top: number; bottomFromBottom: number };
}

export const DESIGNS: Record<LabelDesign, DesignSpec> = {
  classic: { headerBottom: 12.75, footerH: 9.3, lockupCy: 8.0, lockupEmbH: 9.5, lockupMaxW: 42, uidCyFromBottom: 7.4, uidFs: 5.2, uidMaxW: 40 },
  band: { headerBottom: 12.5, footerH: 10.4, lockupCy: 6.3, lockupEmbH: 8.3, lockupMaxW: 42, uidCyFromBottom: 6.9, uidFs: 4.7, uidMaxW: 32 },
  minimal: { headerBottom: 13.55, footerH: 9.25, lockupCy: 8.0, lockupEmbH: 9.2, lockupMaxW: 44, uidCyFromBottom: 4.6, uidFs: 5.4, uidMaxW: 40, rules: { top: 13.4, bottomFromBottom: 9.1 } },
  bar: { headerBottom: 12.2, footerH: 11.0, lockupCy: 7.6, lockupEmbH: 9.2, lockupMaxW: 42, uidCyFromBottom: 5.5, uidFs: 5.6, uidMaxW: 42 },
};

export const DESIGN_LABELS: Record<LabelDesign, string> = {
  classic: 'A  Classic frame',
  band: 'B  Header band',
  minimal: 'C  Minimal lines',
  bar: 'D  Solid ID bar',
};

/** User requested hotel name + UID at bottom. Reserve extra room when hotel name exists. */
export const HOTEL_NAME_EXTRA_H = 3.2;
