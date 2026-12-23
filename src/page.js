import { CITIES } from './cities.js';
import { clean, makeMask } from './mask.js';
import { createScene, KINDS } from './scene.js';
import { dayOf, localToUtc, minuteAt, offsetAt, sunAt } from './sun.js';
import { growTree, idealElevation, scramble } from './tree.js';

const $ = (id) => document.getElementById(id);
export const READABLE = 0.2; // scramble below which people (and OCR) still read the word

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, now = Date.now();
const home = CITIES.find((c) => c.tz === zone) || CITIES.find((c) => offsetAt(now, c.tz) === -new Date().getTimezoneOffset()) || CITIES[0];
const pad = (n) => String(n).padStart(2, '0');
const d0 = new Date();
const state = {
  name: 'Maya', kind: 'cherry', city: home, date: `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`,
  evening: true, soft: true, seed: 1, minute: 0, grow: 0, yaw: 0, pitch: 0, zoom: 1,
};
let tree, mask, day, best, az0, target = 0, held = false, run = 0;

// --- link: #name=Maya&tree=cherry&city=Karachi&date=2026-12-23&sun=am&blur=0&seed=2
function readLink() {
  const q = new URLSearchParams(location.hash.slice(1));
  const name = clean(q.get('name') || '');
  if (name.trim()) state.name = name;
  if (KINDS[q.get('tree')]) state.kind = q.get('tree');
  state.city = CITIES.find((c) => c.name === q.get('city')) || state.city;
  if (/^\d{4}-\d\d-\d\d$/.test(q.get('date')) && !isNaN(Date.parse(q.get('date')))) state.date = q.get('date');
  state.evening = q.get('sun') !== 'am';
  state.soft = q.get('blur') !== '0';
  state.seed = Math.max(1, parseInt(q.get('seed'), 10) || 1);
}
function link() {
  const q = new URLSearchParams({ name: state.name, tree: state.kind, city: state.city.name, date: state.date });
  if (!state.evening) q.set('sun', 'am');
  if (!state.soft) q.set('blur', '0');
  if (state.seed > 1) q.set('seed', state.seed);
  return location.href.split('#')[0] + '#' + q;
}

const scene = createScene($('view'));
const clock = (m) => {
  const t = ((Math.round(m) % 1440) + 1440) % 1440, h = Math.floor(t / 60);
  return `${h % 12 || 12}:${pad(t % 60)} ${h < 12 ? 'am' : 'pm'}`;
};
const turnAt = (s) => { const d = s.az - az0; return Math.atan2(Math.sin(d), Math.cos(d)); };

/** Works out the minute, then grows the tree for it. */
function build() {
  const drawn = makeMask(state.name);
  if (!drawn) return false;
  mask = drawn;
  day = dayOf(state.date, state.city);
  const highest = day.max - 0.02;
  if (highest < 0.07) {
    $('promise').textContent = `The sun hardly rises in ${state.city.name} on that day. Pick another date.`;
    if (tree) return false;
    state.date = `${d0.getFullYear()}-06-21`; $('date').value = state.date;
    return build();
  }
  best = minuteAt(day, Math.min(idealElevation(mask), highest), state.evening);
  const s = day.at(best);
  az0 = s.az;
  tree = growTree(mask, s.el, state.seed);
  scene.setTree(tree); scene.setKind(state.kind);
  const ok = (m) => { const q = day.at(m); return scramble(tree, q.el, turnAt(q)) < READABLE; };
  let a = best, b = best;
  while (a > day.rise && ok(a - 1)) a--;
  while (b < day.set && ok(b + 1)) b++;
  tree.window = [a, b];
  $('time').min = Math.ceil(day.rise); $('time').max = Math.floor(day.set);
  const f = (best - day.rise) / (day.set - day.rise);
  $('mark').style.left = `calc(13px + ${f} * (100% - 26px))`;
  const nice = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const when = (iso) => nice.format(Date.parse(iso));
  $('promise').innerHTML = `At <b>${clock(best)}</b> on ${when(state.date)} in ${state.city.name}, its shadow spells the name.<small></small>`;
  const others = season();
  $('promise').lastChild.textContent = `Readable for about ${b - a + 1} minutes that day${others}.`;
  const plain = state.name.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
  $('latin').textContent = plain ? `${KINDS[state.kind].genus} ${plain.replace(/a$/, '')}${/a$/.test(plain) ? 'ae' : 'ii'}` : KINDS[state.kind].genus;
  document.title = `${state.name.trim()}’s tree · Name Dropping`;
  return true;
}

/** On how many days of the year does the sun pass close enough to the same spot? */
function season() {
  const [y] = state.date.split('-').map(Number), { lat, lon, tz } = state.city;
  let days = 0;
  for (let d = 0; d < 365; d++) {
    const noonish = Date.UTC(y, 0, 1 + d) - offsetAt(Date.UTC(y, 0, 1 + d), tz) * 60000;
    for (let m = best - 80; m <= best + 80; m += 8) {
      const s = sunAt(noonish + m * 60000, lat, lon);
      if (s.el > 0.05 && scramble(tree, s.el, turnAt(s)) < READABLE) { days++; break; }
    }
  }
  return `, and at about that time on ${days} days a year`;
}

// --- picture
const phone = () => innerWidth <= 760;
let frame = 0, moving = false, movingSuns = 10; // suns drawn per picture while things move
function draw() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(); }); }
function paint(fit) {
  const s = day.at(state.minute);
  scene.setGrow(state.grow);
  scene.setSun(s.el, turnAt(s), state.soft ? (moving ? movingSuns : movingSuns > 1 ? 32 : 10) : 1);
  const w = innerWidth, h = innerHeight;
  let rect = fit;
  if (!rect) {
    const box = $('plate').getBoundingClientRect(), bar = $('clock').getBoundingClientRect();
    rect = phone() ? [-0.93, 0.93, 1 - (2 * (bar.top - 12)) / h, 1 - (2 * (Math.min(box.bottom, h * 0.5) + 12)) / h]
      : [(2 * (box.right + 24)) / w - 1, 1 - 60 / w, 1 - (2 * (bar.top - 24)) / h, 1 - 70 / h];
  }
  // Low and level while the shadow is a mess, up in the air when it is time to read it.
  const near = held ? 0 : Math.exp(-(((state.minute - best) / 55) ** 2));
  const pitch = held ? state.pitch : 0.27 + (phone() ? 0.68 : 0.5) * near * Math.min(1, state.grow);
  const yaw = held ? state.yaw : 0.85 - 0.91 * near;
  if (!held) { state.pitch = pitch; state.yaw = yaw; }
  scene.look(yaw, pitch, state.zoom, rect);
  scene.render();
  $('now').textContent = clock(state.minute);
  $('time').value = state.minute;
  $('time').setAttribute('aria-valuetext', clock(state.minute));
}

const ease = (t) => t * t * (3 - 2 * t);
function animate(seconds, step) {
  const me = ++run, start = performance.now();
  let last = start, slow = 0;
  moving = true;
  $('play').textContent = 'Pause';
  return new Promise((done) => {
    const tick = (t) => {
      if (me !== run) return done(false);
      const gap = t - last; last = t;
      slow = gap > 250 ? slow + 4 : gap > 45 ? slow + 1 : 0;
      if (slow > 6) movingSuns = 1; // too much for this device
      const f = Math.min(1, Math.max(0, (t - start) / 1000 / seconds));
      if (f === 1) moving = false;
      step(f); paint();
      if (f < 1) requestAnimationFrame(tick); else { $('play').textContent = 'Play the day'; done(true); }
    };
    requestAnimationFrame(tick);
  });
}
function stop() { run++; moving = false; $('play').textContent = 'Play the day'; }

const before = () => state.evening ? Math.max(day.noon - 40, best - 230) : Math.max(day.rise + 8, best - 230);
async function show() {
  held = false; state.zoom = 1; state.soft = $('soft').checked;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { stop(); state.grow = 2; state.minute = best; return paint(); }
  const t0 = before();
  state.minute = t0; state.grow = 0;
  if (await animate(3.2, (f) => { state.grow = f * 1.5; })) { state.grow = 2; await sweep(t0, best, 5); }
}
const sweep = (a, b, s) => animate(s, (f) => { state.minute = a + (b - a) * (f < 1 ? 1 - Math.pow(1 - ease(f), 1.7) : 1); });
async function play() {
  state.grow = 2; held = false;
  const a = day.rise + 5, b = day.set - 3;
  if (await sweep(a, best, 6)) {
    await new Promise((r) => { const me = run; setTimeout(() => (me === run ? r() : 0), 1800); });
    await sweep(best, b, 4);
  }
}

// --- controls
function grow() { $('name').value = state.name; if (build()) { history.replaceState(null, '', link()); show(); } }
let typing;
$('name').addEventListener('input', () => {
  clearTimeout(typing);
  typing = setTimeout(() => { const n = clean($('name').value); if (n.trim() && n !== state.name) { state.name = n; if (build()) { history.replaceState(null, '', link()); show(); } } }, 550);
});
$('plate').addEventListener('submit', (e) => { e.preventDefault(); $('name').blur(); });
$('name').addEventListener('blur', () => { $('name').value = clean($('name').value).trim() || state.name; });
$('kinds').insertAdjacentHTML('beforeend', `<div>${Object.entries(KINDS).map(([k, v]) => `<label title="${v.label}"><input type="radio" name="kind" value="${k}" aria-label="${v.label}" style="--c:${v.swatch}"></label>`).join('')}</div>`);
$('kinds').addEventListener('change', (e) => { state.kind = e.target.value; scene.setKind(state.kind); $('latin').textContent = $('latin').textContent.replace(/^\S+/, KINDS[state.kind].genus); history.replaceState(null, '', link()); draw(); });
$('city').innerHTML = CITIES.map((c) => `<option>${c.name}</option>`).join('');
$('city').addEventListener('change', () => { state.city = CITIES.find((c) => c.name === $('city').value); grow(); });
$('date').addEventListener('change', () => { if ($('date').value) { state.date = $('date').value; grow(); } });
document.querySelectorAll('[name=half]').forEach((r) => r.addEventListener('change', () => { state.evening = r.value === 'pm'; grow(); }));
$('soft').addEventListener('change', () => { state.soft = $('soft').checked; history.replaceState(null, '', link()); draw(); });
$('again').addEventListener('click', () => { state.seed++; grow(); });
$('time').addEventListener('input', () => {
  stop(); state.grow = 2; moving = true;
  const v = +$('time').value;
  state.minute = Math.abs(v - best) < 3 ? best : v; // the minute is easy to hit
  draw();
});
$('time').addEventListener('change', () => { moving = false; draw(); });
$('play').addEventListener('click', () => ($('play').textContent === 'Pause' ? (stop(), draw()) : play()));
$('link').addEventListener('click', async () => {
  let ok = true;
  try { await navigator.clipboard.writeText(link()); } catch { ok = false; history.replaceState(null, '', link()); }
  $('link').textContent = ok ? 'Link copied' : 'It’s in the address bar';
  setTimeout(() => { $('link').textContent = 'Copy link'; }, 1800);
});
$('save').addEventListener('click', async () => {
  stop();
  const c = picture(), blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = ['name-dropping', ...(state.name.normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/gi) || [])].join('-') + '.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 9999);
});
/** The tree at its minute, 1600 x 900, with a caption. */
function picture() {
  const keep = [state.minute, state.grow, state.zoom, held];
  [state.minute, state.grow, state.zoom, held] = [best, 2, 1, false];
  scene.size(1600, 900, 1); paint([-0.93, 0.93, -0.72, 0.9]);
  const c = document.createElement('canvas'); c.width = 1600; c.height = 900;
  const g = c.getContext('2d'); g.drawImage($('view'), 0, 0);
  g.fillStyle = '#22302b'; g.fillRect(0, 824, 1600, 76);
  g.fillStyle = '#f4efe0'; g.font = '700 34px Rokkitt, serif'; g.textBaseline = 'middle';
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(state.date));
  g.fillText(`${state.name.trim()}’s tree`, 40, 864);
  g.textAlign = 'right'; g.font = '400 30px Rokkitt, serif'; g.fillText(`${state.city.name}, ${day}, ${clock(best)}`, 1560, 864);
  [state.minute, state.grow, state.zoom, held] = keep;
  resize();
  return c;
}

// --- looking around
const view = $('view'), fingers = new Map();
let spread = 0;
view.addEventListener('pointerdown', (e) => { view.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); spread = 0; });
view.addEventListener('pointermove', (e) => {
  const old = fingers.get(e.pointerId);
  if (!old) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  held = true;
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (spread) state.zoom = Math.min(5, Math.max(0.5, (state.zoom * d) / spread));
    spread = d;
  } else {
    state.yaw -= (e.clientX - old[0]) * 0.006;
    state.pitch = Math.min(1.5, Math.max(0.04, state.pitch + (e.clientY - old[1]) * 0.005));
  }
  draw();
});
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, (e) => { fingers.delete(e.pointerId); spread = 0; });
view.addEventListener('wheel', (e) => { e.preventDefault(); held = true; state.zoom = Math.min(5, Math.max(0.5, state.zoom * Math.exp(-e.deltaY * 0.001))); draw(); }, { passive: false });

function resize() { scene.size(innerWidth, innerHeight, Math.min(2, devicePixelRatio)); if (day) paint(); }
addEventListener('resize', resize);
addEventListener('hashchange', () => { readLink(); sync(); grow(); });
$('more').addEventListener('toggle', () => { if (!phone()) draw(); });

function sync() {
  $('name').value = state.name; $('city').value = state.city.name; $('date').value = state.date; $('soft').checked = state.soft;
  document.querySelector(`[name=half][value=${state.evening ? 'pm' : 'am'}]`).checked = true;
  document.querySelector(`[name=kind][value=${state.kind}]`).checked = true;
}
window.nameDropping = { state, scene, build, paint, show, stop, picture, get tree() { return tree; }, get mask() { return mask; }, get day() { return day; }, get best() { return best; }, turnAt };

readLink(); sync();
await Promise.all([document.fonts.load('600 40px Fredoka', 'Aé'), document.fonts.load('700 40px Rokkitt'), document.fonts.load('400 20px Rokkitt')]).catch(() => {});
scene.size(innerWidth, innerHeight, Math.min(2, devicePixelRatio));
if (!location.hash.includes('still')) grow(); else { build(); state.grow = 2; state.minute = best; paint(); }
