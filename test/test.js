// node --test test/test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIES } from '../src/cities.js';
import { dayOf, localToUtc, minuteAt } from '../src/sun.js';
import { growTree, H, idealElevation, scramble, sunVector } from '../src/tree.js';

const city = (n) => CITIES.find((c) => c.name === n), deg = 180 / Math.PI;
// Two letters, "I" and "O", drawn as boxes.
const mask = { w: 160, h: 100, d: new Uint8Array(16000) };
for (let y = 0; y < 100; y++) for (let x = 0; x < 160; x++) {
  mask.d[y * 160 + x] = x < 24 || (x >= 60 && (x < 84 || x >= 136 || y < 22 || y >= 78)) ? 1 : 0;
}

test('noon height of the sun matches 90° - latitude ± 23.44° at the solstices', () => {
  assert.ok(Math.abs(dayOf('2026-12-21', city('Karachi')).max * deg - (90 - 24.86 - 23.44)) < 0.1);
  assert.ok(Math.abs(dayOf('2026-06-21', city('London')).max * deg - (90 - 51.51 + 23.44)) < 0.1);
  assert.ok(Math.abs(dayOf('2026-12-21', city('Sydney')).max * deg - (90 - 33.87 + 23.44)) < 0.1);
});
test('equinox day is about 12 hours long everywhere', () => {
  for (const c of CITIES) { const d = dayOf('2026-03-20', c); assert.ok(Math.abs(d.set - d.rise - 720) < 12, c.name); }
});
test('local time, also in summer time', () => {
  assert.equal(new Date(localToUtc('2026-07-04', 720, 'Europe/London')).toISOString(), '2026-07-04T11:00:00.000Z');
  assert.equal(new Date(localToUtc('2026-12-23', 720, 'Asia/Karachi')).toISOString(), '2026-12-23T07:00:00.000Z');
});
test('minuteAt finds the asked height, before and after noon', () => {
  const d = dayOf('2026-12-23', city('Karachi'));
  for (const pm of [false, true]) { const m = minuteAt(d, 0.4, pm); assert.ok(Math.abs(d.at(m).el - 0.4) < 0.005); assert.equal(m > d.noon, pm); }
});

const el = idealElevation(mask), tree = growTree(mask, el);
test('every leaf shades a spot inside a letter', () => {
  const s = sunVector(el, 0);
  for (const { p } of tree.leaves) {
    const u = p[0] - (s[0] * p[1]) / s[1], v = -(p[2] - (s[2] * p[1]) / s[1]);
    const x = Math.floor(((u - tree.u0) / tree.L) * mask.w), y = Math.floor((1 - v / H) * mask.h);
    assert.equal(mask.d[y * mask.w + x], 1);
  }
});
test('the letters are filled', () => {
  const G = 40, // cells of 9 cm; a leaf is 12 to 17 cm long, so it also shades the cells next to its own
     hit = new Set();
  for (const l of tree.leaves) hit.add(Math.floor(((l.u - tree.u0) / H) * G) + ',' + Math.floor((l.v / H) * G));
  let need = 0, got = 0;
  for (let y = 0; y < G; y++) for (let x = 0; x < G * 1.6; x++) {
    const at = (dx, dy) => mask.d[Math.floor((1 - (y + dy) / G) * 99.9) * 160 + Math.floor(((x + dx) / G) * 100)] === 1;
    if (at(-1, 0.5) && at(2, 0.5) && at(0.5, -1) && at(0.5, 2)) { need++; if ([-1, 0, 1].some((a) => [-1, 0, 1].some((b) => hit.has(`${x + a},${y + b}`)))) got++; }
  }
  assert.ok(got / need > 0.99, `${got}/${need}`);
});
test('it is one tree: every node leads back to the root', () => {
  for (let i = 1; i < tree.par.length; i++) assert.ok(tree.par[i] >= 0 && tree.par[i] < i);
  assert.ok(tree.nodes.flat().every(Number.isFinite) && tree.radius.every((r) => r > 0));
});
test('the shadow is exact at its minute and falls apart later', () => {
  assert.ok(scramble(tree, el, 0) < 1e-6);
  assert.ok(scramble(tree, el + 0.35, 0.5) > 0.4);
});
test('same seed, same tree; other seed, other tree', () => {
  assert.deepEqual(growTree(mask, el).nodes, tree.nodes);
  assert.notDeepEqual(growTree(mask, el, 2).nodes, tree.nodes);
});
