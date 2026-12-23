// Draws the name once, flat, to know where the letters are.
export const clean = (s) => [...s.normalize('NFC').replace(/[\p{C}<>]/gu, (c) => (c === '\u200c' ? c : '')).replace(/\s+/g, ' ').trimStart()].slice(0, 12).join('');

export function makeMask(name) {
  const h = 120, latin = /^[\p{Script=Latin}\p{N}\p{P}\p{S} ]+$/u.test(name);
  const text = latin ? name.toLocaleUpperCase('en') : name;
  const c = document.createElement('canvas');
  const g = c.getContext('2d', { willReadFrequently: true });
  const font = `600 ${h}px Fredoka, "Noto Sans Arabic", "Noto Sans", sans-serif`;
  g.font = font;
  // Letters that are drawn one by one get extra air, so that leaves don't close the gaps.
  const parts = latin ? [...text] : [text], gap = latin ? h * 0.1 : 0;
  c.width = Math.ceil(parts.reduce((a, p) => a + g.measureText(p).width + gap, 0) + h * 2);
  c.height = h * 3;
  g.font = font;
  g.textBaseline = 'alphabetic';
  let x = h;
  if (!latin) { g.lineWidth = h * 0.05; g.lineJoin = 'round'; g.strokeText(text, x, h * 1.9); }
  for (const p of parts) { g.fillText(p, x, h * 1.9); x += g.measureText(p).width + gap; }
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let l = c.width, r = -1, t = c.height, b = -1;
  for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) if (data[(y * c.width + i) * 4 + 3] > 127) {
    l = Math.min(l, i); r = Math.max(r, i); t = Math.min(t, y); b = Math.max(b, y);
  }
  if (r < 0) return null;
  const w = r - l + 1, hh = b - t + 1, d = new Uint8Array(w * hh);
  for (let y = 0; y < hh; y++) for (let i = 0; i < w; i++) d[y * w + i] = data[((y + t) * c.width + i + l) * 4 + 3] > 127 ? 1 : 0;
  return { w, h: hh, d };
}
