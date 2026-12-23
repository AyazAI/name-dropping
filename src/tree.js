// Grows a tree whose shadow is a word.
//
// Ground coordinates: u runs along the shadow (the reading direction), v is "up" on the letters.
// World coordinates:  x = u, y = height, z = -v. At the chosen minute the sun stands on the -x side.
//
// Anything placed on the sun ray that ends at (u, v) casts its shadow on (u, v), however far up the
// ray it sits. That distance is free, so it is used to make the crown round and tree-like.

export const H = 3.5; // height of the letters on the ground, in metres

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sun height that gives a crown of good proportions for a word of this length. */
export function idealElevation(mask) {
  return Math.min(0.72, Math.max(0.2, Math.atan((1.75 * mask.h) / mask.w)));
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(k, v) {
    const K = this.k, V = this.v;
    let i = K.length;
    while (i) {
      const p = (i - 1) >> 1;
      if (K[p] <= k) break;
      K[i] = K[p]; V[i] = V[p]; i = p;
    }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= k) break;
        K[i] = K[c]; V[i] = V[c]; i = c;
      }
      K[i] = k; V[i] = v;
    }
    return top;
  }
}

/**
 * mask: { w, h, d } where d[y * w + x] is 1 inside a letter and row 0 is the top.
 * el:   height of the sun at the chosen minute, in radians.
 */
export function growTree(mask, el, seed = 1) {
  const rand = rng(seed);
  const sin = Math.sin(el), cos = Math.cos(el), tan = sin / cos;
  const L = (mask.w / mask.h) * H;
  const crown = L * tan, trunk = Math.min(0.5 * H, 1.6 * H * tan);
  const u0 = trunk / tan; // the word starts where the shadow of the trunk ends
  const inside = (u, v) => {
    const x = Math.floor(((u - u0) / L) * mask.w), y = Math.floor((1 - v / H) * mask.h);
    return x >= 0 && y >= 0 && x < mask.w && y < mask.h && mask.d[y * mask.w + x] === 1;
  };
  // A point d metres towards the sun from the middle of the crown, still on the ray to (u, v).
  const place = (u, v, d) => [-d * cos, u * tan + d * sin, -v];
  // How deep the crown is there: an egg shape with a few lumps.
  const p1 = rand() * 6.3, p2 = rand() * 6.3;
  const depth = (u, v) => {
    const k = Math.min(1, Math.max(0, (u - u0) / L)), w = Math.min(1, Math.abs(v / H - 0.5) * 2);
    const egg = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(k - 0.42) / 0.62, 2.2)));
    return H * 0.62 * (0.3 + 0.7 * egg) * Math.sqrt(1 - 0.62 * w * w) * (1 + 0.13 * Math.sin(k * 11 + p1) + 0.1 * Math.sin(v * 2.4 + k * 5 + p2));
  };

  // 1. Twig tips, spread evenly over the letters as the sun sees them.
  const area = mask.d.reduce((a, b) => a + b, 0) / (mask.w * mask.h) * L * sin * H;
  const step = Math.sqrt(area / 950);
  const tips = [];
  for (let a = step / 2; a < L * sin; a += step) for (let v = step / 2; v < H; v += step) {
    const u = u0 + (a + (rand() - 0.5) * step) / sin, w = v + (rand() - 0.5) * step;
    if (!inside(u, w)) continue;
    const D = depth(u, w), r = 2 * rand() - 1;
    tips.push([u, w, D * Math.sign(r) * Math.pow(Math.abs(r), 0.75)]);
  }
  for (let i = tips.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [tips[i], tips[j]] = [tips[j], tips[i]]; }

  // 2. Limbs: cheapest routes from the trunk to every tip. Wood may leave the letters, but pays a toll,
  //    so limbs hide behind the strokes and cross the gaps where they are narrowest.
  const TOLL = 22, du = Math.min(0.18 / tan, 0.09 * H), dv = 0.175, dd = 0.27;
  const R = H * 0.8;
  const nu = Math.ceil((L + 2 * du) / du) + 1, nv = Math.ceil(H / dv) + 1, nd = 2 * Math.ceil(R / dd) + 1;
  const N = nu * nv * nd, uAt = (i) => u0 + (i - 1) * du, vAt = (j) => j * dv, dAt = (k) => (k - (nd - 1) / 2) * dd;
  const id = (i, j, k) => (i * nv + j) * nd + k;
  const nearest = ([u, v, d]) => id(
    Math.min(nu - 1, Math.max(0, Math.round((u - u0) / du) + 1)),
    Math.min(nv - 1, Math.max(0, Math.round(v / dv))),
    Math.min(nd - 1, Math.max(0, Math.round(d / dd) + (nd - 1) / 2)));
  const toll = new Float32Array(N);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const m = inside(uAt(i), vAt(j)) ? 1 : 1 + TOLL, D = depth(uAt(i), vAt(j)) + dd;
    for (let k = 0; k < nd; k++) toll[id(i, j, k)] = (Math.abs(dAt(k)) > D ? 6 : 1) * m * (0.6 + 0.8 * rand());
  }
  const hops = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    if (a || b || c) hops.push([a, b, c, Math.hypot(c * dd * cos, a * du * tan + c * dd * sin, b * dv)]);
  }
  const cell = (n) => { const k = n % nd, q = (n - k) / nd, j = q % nv; return [(q - j) / nv, j, k]; };
  const where = (n) => { const [i, j, k] = cell(n); return place(uAt(i), vAt(j), dAt(k)); };
  const apart = (a, b) => { const p = where(a), q = where(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const vRoot = 0.09 * H;
  const root = nearest([u0 - du, vRoot, 0]);
  const parent = new Int32Array(N).fill(-2), length = new Float32Array(N);
  parent[root] = -1;
  const inTree = [root];
  const dist = new Float32Array(N), prev = new Int32Array(N);
  dist.fill(Infinity); prev.fill(-1);
  let known = 0;
  // Costs only ever fall as the tree grows, so each call carries on from the last one.
  const spread = () => {
    const heap = new Heap(), done = new Uint8Array(N);
    for (; known < inTree.length; known++) { const n = inTree[known]; dist[n] = Math.min(dist[n], length[n] * 0.3); heap.push(dist[n], n); }
    while (heap.size) {
      const n = heap.pop();
      if (done[n]) continue;
      done[n] = 1;
      const [i, j, k] = cell(n);
      for (const [a, b, c, len] of hops) {
        const x = i + a, y = j + b, z = k + c;
        if (x < 0 || y < 0 || z < 0 || x >= nu || y >= nv || z >= nd) continue;
        const m = id(x, y, z), t = dist[n] + len * 0.5 * (toll[n] + toll[m]);
        if (t < dist[m]) { dist[m] = t; prev[m] = n; heap.push(t, m); }
      }
    }
  };
  const attach = (t) => {
    const path = [];
    let n = t.node;
    while (parent[n] === -2) { path.push(n); n = prev[n]; }
    while (path.length) { const m = path.pop(); parent[m] = n; length[m] = length[n] + apart(m, n); inTree.push(m); n = m; }
  };
  for (const t of tips) t.node = nearest(t);
  // The tip that is hardest to reach gets its limb first, so each gap is crossed once and then shared.
  for (let r = 0; r < 24; r++) {
    spread();
    let worst = tips[0];
    for (const t of tips) if (dist[t.node] > dist[worst.node]) worst = t;
    if (r > 3 && dist[worst.node] < 5) break;
    attach(worst);
  }
  let from = 0;
  for (const share of [0.08, 0.35, 1]) { // twigs branch off the limbs later
    spread();
    for (const to = Math.ceil(tips.length * share); from < to; from++) attach(tips[from]);
  }

  // 3. Turn the routes into nodes: the trunk, then limbs, then one last twig to each tip.
  const pos = [], par = [], uv = [], index = new Map();
  const TR = 9;
  const [rx, ry, rz] = place(u0 - du, vRoot, 0);
  const bend = (rand() - 0.5) * 0.5;
  for (let i = 0; i <= TR; i++) {
    const f = i / TR;
    pos.push([rx + bend * Math.sin(f * Math.PI), ry * f, rz + 0.05 * Math.sin(f * 5)]);
    par.push(i - 1);
  }
  index.set(root, TR);
  for (const n of inTree) {
    if (n === root) continue;
    index.set(n, pos.length);
    par.push(index.get(parent[n]));
    pos.push(where(n));
  }
  for (const t of tips) { t.at = pos.length; par.push(index.get(t.node)); pos.push(place(t[0], t[1], t[2])); }
  const n = pos.length;
  const load = new Float32Array(n), kids = Array.from({ length: n }, () => []);
  for (const t of tips) load[t.at] = 1;
  for (let i = n - 1; i > 0; i--) { load[par[i]] += load[i]; kids[par[i]].push(i); }
  const heir = kids.map((c) => c.reduce((a, b) => (a < 0 || load[b] > load[a] ? b : a), -1));
  const shades = (p) => inside(p[0] + p[1] / tan, -p[2]);
  // Relax the steps of the grid into curves.
  for (let r = 0; r < 5; r++) {
    const old = pos.map((p) => p.slice());
    for (let i = 1; i < n; i++) {
      const c = heir[i];
      if (c < 0) continue;
      const p = [0, 1, 2].map((a) => old[i][a] * 0.45 + (old[par[i]][a] + old[c][a]) * 0.275);
      if (shades(p) || !shades(old[i])) pos[i] = p; // don't cut corners out of a letter
    }
  }
  const radius = Float32Array.from(load, (l) => 0.01 * Math.min(1, sin / 0.36) * Math.pow(l, 0.4));
  for (let i = 0; i <= TR; i++) radius[i] = radius[TR] * (1 + 0.5 * Math.pow(1 - i / TR, 3));
  const birth = new Float32Array(n);
  let far = 0;
  for (let i = 1; i < n; i++) {
    const p = pos[i], q = pos[par[i]];
    birth[i] = birth[par[i]] + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    far = Math.max(far, birth[i]);
  }
  for (let i = 0; i < n; i++) birth[i] /= far;
  // Chains: a limb carries on through its biggest child, the others start chains of their own.
  const chains = [];
  const todo = [[0, -1]];
  while (todo.length) {
    let [i, p] = todo.pop();
    const chain = p < 0 ? [] : [p];
    while (i >= 0) {
      chain.push(i);
      for (const c of kids[i]) if (c !== heir[i]) todo.push([c, i]);
      i = heir[i];
    }
    chains.push(chain);
  }

  // 4. Leaves, around the tips and only where their shadow stays inside a letter.
  const size = Math.min(0.17, Math.max(0.06, 0.29 * sin));
  const count = Math.min(40000, Math.max(5000, Math.round((area * 8) / (size * size * 0.3))));
  const each = Math.ceil(count / tips.length), leaves = [];
  const fits = (u, v) => {
    const a = (0.46 * size) / sin, b = 0.42 * size;
    return inside(u - a, v) && inside(u + a, v) && inside(u, v - b) && inside(u, v + b);
  };
  for (const t of tips) for (let i = 0; i < each; i++) for (let tries = 0; tries < 9; tries++) {
    const s = 1.7 * step * (tries < 6 ? 1 : 0.4);
    const u = t[0] + ((rand() - 0.5) * s) / sin, v = t[1] + (rand() - 0.5) * s;
    if (!fits(u, v)) continue;
    const d = t[2] + (rand() - 0.5) * 0.45;
    leaves.push({ p: place(u, v, d), u, v, birth: birth[t.at], r: [rand(), rand(), rand(), rand()] });
    break;
  }
  return { L, u0, el, trunk, height: trunk + crown, size, stroke: 0.2 * H, tips: tips.length, nodes: pos, par, radius, birth, chains, leaves };
}

/** Direction to the sun in tree coordinates, for a sun turned `turn` radians clockwise from its place at the chosen minute. */
export function sunVector(el, turn) {
  return [-Math.cos(el) * Math.cos(turn), Math.sin(el), -Math.cos(el) * Math.sin(turn)];
}

/**
 * How far the leaves' shadows stray from the letters, in stroke widths.
 * The whole shadow may slide, stretch or lean (an affine map) and still be read; what is left over is scramble.
 */
export function scramble(tree, el, turn) {
  if (el < 0.035) return 9;
  const s = sunVector(el, turn), step = Math.max(1, Math.floor(tree.leaves.length / 300));
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0], pts = [];
  for (let i = 0; i < tree.leaves.length; i += step) {
    const { p, u, v } = tree.leaves[i], f = p[1] / s[1];
    const q = [u - tree.u0 - tree.L / 2, v, 1], x = p[0] - s[0] * f, y = -(p[2] - s[2] * f);
    for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) S[a][b] += q[a] * q[b]; bx[a] += q[a] * x; by[a] += q[a] * y; }
    pts.push([q, x, y]);
  }
  const ax = solve(S, bx), ay = solve(S, by);
  let sum = 0;
  for (const [q, x, y] of pts) {
    sum += (x - ax[0] * q[0] - ax[1] * q[1] - ax[2]) ** 2 / (ax[0] ** 2 + ax[1] ** 2) + (y - ay[0] * q[0] - ay[1] * q[1] - ay[2]) ** 2;
  }
  return Math.sqrt(sum / pts.length) / tree.stroke;
}

function solve(S, b) {
  const m = S.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = 0; r < 3; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let c = i; c < 4; c++) m[r][c] -= f * m[i][c]; }
  }
  return m.map((r, i) => r[3] / r[i]);
}
