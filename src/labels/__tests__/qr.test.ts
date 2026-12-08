import jsQR from 'jsqr';
import { expect, it } from 'vitest';
import { qrMatrix } from '../qr';

function rasterQr(payload: string) {
  const m = qrMatrix(payload, 'Q');
  const n = m.length; const quiet = 4; const scale = 4;
  const size = (n + quiet * 2) * scale;
  const pixels = new Uint8ClampedArray(size * size * 4); pixels.fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!m[y][x]) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const px = (((quiet + y) * scale + dy) * size + ((quiet + x) * scale + dx)) * 4;
      pixels[px] = pixels[px + 1] = pixels[px + 2] = 0; pixels[px + 3] = 255;
    }
  }
  return { pixels, size };
}

it('renders scannable QR matrix + quiet zone', () => {
  const payload = 'BD-XY9999';
  const { pixels, size } = rasterQr(payload);
  expect(jsQR(pixels, size, size)?.data).toBe(payload);
});
