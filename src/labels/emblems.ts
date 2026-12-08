import type { EmblemKey } from './types';

let cache: Promise<Record<EmblemKey, string>> | null = null;

async function toDataUri(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(blob); });
}
async function preload(uri: string) { const img = new Image(); img.src = uri; await img.decode(); }

export function loadEmblems(): Promise<Record<EmblemKey, string>> {
  cache ??= (async () => {
    // Required real artwork; currently repository has unchanged placeholder copies only.
    const colorUrl = new URL('../assets/brand/emblem-color.png', import.meta.url).href;
    const blackUrl = new URL('../assets/brand/emblem-black.png', import.meta.url).href;
    const whiteUrl = new URL('../assets/brand/emblem-white.png', import.meta.url).href;
    const [color, black, white] = await Promise.all([colorUrl, blackUrl, whiteUrl].map(toDataUri));
    await Promise.all([color, black, white].map(preload));
    return { color, black, white };
  })();
  return cache;
}
