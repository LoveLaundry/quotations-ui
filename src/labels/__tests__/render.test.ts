import { describe, expect, it } from 'vitest';
import { DEFAULT_LABEL_SETTINGS, type LabelDesign, type ColorMode } from '../types';
import { renderLabel, type RenderDeps } from '../render';
import { approxMeasurer } from '../fonts';
import { MIN_MODULE_DOTS } from '../designs';
import { LabelFitError } from '../types';

const TEST_EMBLEMS = { color: 'data:image/png;base64,color', black: 'data:image/png;base64,black', white: 'data:image/png;base64,white' };
const deps: RenderDeps = { measure: approxMeasurer, emblems: TEST_EMBLEMS };
const DESIGNS: LabelDesign[] = ['classic', 'band', 'minimal', 'bar'];
const MODES: ColorMode[] = ['color', 'mono'];
const item = { uid: 'BD-XY9999', hotelName: 'Harbour Hotel' };

describe.each(DESIGNS.flatMap((d) => MODES.map((m) => [d, m] as const)))('%s / %s', (design, colorMode) => {
  const st = { ...DEFAULT_LABEL_SETTINGS, design, colorMode };
  const { svg, layout } = renderLabel(st, item, deps);

  it('prints UID + hotel name + shared brand + correct emblem', () => {
    expect(svg).toContain('BD-XY9999');
    expect(svg).toContain('Harbour Hotel');
    expect(svg).toContain('LoveLaundry');
    expect(svg).toContain('width="50mm" height="60mm"');
    const onDark = design === 'band';
    const key = onDark ? 'white' : colorMode === 'color' ? 'color' : 'black';
    expect(svg).toContain(TEST_EMBLEMS[key as keyof typeof TEST_EMBLEMS]);
  });

  it('QR uses printed UID by default + separate payload does not change UID', () => {
    expect(svg).toContain('id="label-uid"');
    const withPayload = renderLabel(st, { ...item, payload: 'https://example.invalid/linen/BD-XY9999' }, deps).svg;
    expect(withPayload).toContain('BD-XY9999');
    expect(withPayload).not.toContain('>https://example.invalid/linen/BD-XY9999<');
  });

  it('mono emits only black + white print colours in SVG (raster emblem checked separately)', () => {
    if (colorMode !== 'mono') return;
    const colours = (svg.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).map((c) => c.toLowerCase());
    expect(colours.every((c) => c === '#000000' || c === '#ffffff' || c === '#fff' || c === '#000')).toBe(true);
  });

  it('layout snaps modules + reserves hotel name + clear quiet zone', () => {
    expect(layout.moduleDots).toBeGreaterThanOrEqual(MIN_MODULE_DOTS);
    expect(layout.quiet).toBeGreaterThanOrEqual(2);
    expect(layout.quiet).toBeGreaterThanOrEqual(4);
    expect(layout.extraHotelNameH).toBeGreaterThan(0);
    expect(Number.isInteger(layout.moduleDots)).toBe(true);
  });
});

it('actual module physical size snaps to whole printer dots', () => {
  const st = { ...DEFAULT_LABEL_SETTINGS };
  const { layout } = renderLabel(st, item, deps);
  const physicalDots = layout.mod * layout.s * (st.dpi / 25.4);
  expect(Math.abs(physicalDots - Math.round(physicalDots))).toBeLessThan(1e-6);
  expect(layout.moduleDots).toBe(Math.round(physicalDots));
});

it('XML escapes UID + hotel name and no QR payload changes UID validation', () => {
  const { svg } = renderLabel(DEFAULT_LABEL_SETTINGS, { uid: 'BD-XY9999', hotelName: `<Hotel & "Spa">` }, deps);
  expect(svg).toContain('&lt;Hotel &amp; &quot;Spa&quot;&gt;');
  expect(() => renderLabel(DEFAULT_LABEL_SETTINGS, { uid: 'bad\u0000id' }, deps)).toThrow(LabelFitError);
});

it('refuses layouts that cannot hold readable QR', () => {
  expect(() => renderLabel({ ...DEFAULT_LABEL_SETTINGS, widthMm: 10, heightMm: 12 }, item, deps)).toThrow(LabelFitError);
});
