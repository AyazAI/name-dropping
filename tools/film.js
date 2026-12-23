// Films the demo: node tools/film.js   (needs ffmpeg and Chrome; draws frame by frame, so it can take minutes)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const FPS = 30, LANES = 4, only = process.argv[2]?.split(',').map(Number); // film.js 90,300 draws just those frames
const URL_ = new URL('../index.html', import.meta.url).href;
const ease = (t) => t * t * (3 - 2 * t), clamp = (t) => Math.min(1, Math.max(0, t));
const mix = (a, b, t) => a + (b - a) * ease(clamp(t));

// every scene: name, tree, seconds, and f(t) => { m: minutes from the minute, grow, caption, yaw?, pitch? }
const SCENES = [
  ['Maya', 'cherry', 14.4, (t) => ({
    grow: Math.min(2, 1.5 * clamp(t / 3.3)), m: t < 10.8 ? mix(-215, 0, (t - 2.6) / 6.2) : mix(0, 75, (t - 11.3) / 3),
    caption: t < 5 ? 'Just a cherry tree.' : t < 8.6 ? 'Wait for it.' : t < 11.7 ? 'There.' : 'And gone.',
  })],
  ...[['Omar', 'neem'], ['Priya', 'jacaranda'], ['Lucas', 'maple'], ['Emma', 'ginkgo']].map(([n, k]) => [n, k, 2.2, (t) => ({ grow: 2, m: mix(-85, 0, t / 1.25), caption: 'Any name works.' })]),
  ['Maya', 'cherry', 3.4, (t) => ({ grow: 2, m: 0, yaw: mix(-0.06, 0.62, t / 3.4), pitch: mix(0.77, 0.5, t / 3.4), caption: 'Grow one for your name. Free, open source.' })],
];
const jobs = [];
let k = 0;
SCENES.forEach(([, , secs], s) => { for (let i = 0; i < Math.round(secs * FPS); i++) jobs.push({ s, t: i / FPS, k: k++ }); });
const todo = only ? jobs.filter((j) => only.includes(j.k)) : jobs;
const out = '/tmp/film';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const size = Math.ceil(todo.length / LANES), start = Date.now();
await Promise.all(Array.from({ length: LANES }, async (_, lane) => {
  const mine = todo.slice(lane * size, (lane + 1) * size);
  if (!mine.length) return;
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true, isMobile: true });
  await page.goto(`${URL_}#name=Maya&city=Karachi&date=2026-12-23&blur=0&still`);
  await page.waitForFunction(() => window.nameDropping?.tree);
  let built = -1, same = '', last;
  for (const { s, t, k } of mine) {
    const [name, kind, , f] = SCENES[s];
    if (built !== s) { await page.evaluate(([name, kind]) => { const n = window.nameDropping; n.state.name = name; n.state.kind = kind; n.build(); }, [name, kind]); built = s; }
    const now = JSON.stringify([s, f(t)]);
    if (now !== same) last = await page.evaluate((o) => {
      const n = window.nameDropping, near = Math.exp(-((o.m / 55) ** 2)), q = n.day.at(n.best + o.m);
      n.scene.setGrow(o.grow); n.scene.setSun(q.el, n.turnAt(q), 12);
      n.scene.look(o.yaw ?? 0.85 - 0.91 * near, o.pitch ?? 0.27 + 0.5 * near * Math.min(1, o.grow), 1, [-0.92, 0.92, -0.66, 0.9]);
      n.scene.render();
      const c = window.film ||= Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), g = c.getContext('2d');
      g.drawImage(document.getElementById('view'), 0, 0, 1280, 720);
      g.fillStyle = '#22302b'; g.fillRect(0, 640, 1280, 80);
      const m = ((Math.round(n.best + o.m) % 1440) + 1440) % 1440, h = Math.floor(m / 60);
      g.textBaseline = 'middle'; g.font = '700 42px Rokkitt'; g.fillStyle = Math.abs(o.m) < 1 ? '#ffcf70' : '#f4efe0'; g.textAlign = 'left';
      g.fillText(`${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`, 48, 682);
      g.font = '400 36px Rokkitt'; g.fillStyle = '#f4efe0'; g.textAlign = 'right'; g.fillText(o.caption, 1232, 682);
      return c.toDataURL('image/jpeg', 0.93).split(',')[1];
    }, f(t));
    same = now;
    writeFileSync(`${out}/${String(k).padStart(4, '0')}.jpg`, Buffer.from(last, 'base64'));
  }
}));
await browser.close();
console.log(`${todo.length} frames in ${Math.round((Date.now() - start) / 1000)} s, to ${out}`);
if (!only) spawn('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', `${out}/%04d.jpg`, '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'demo.mp4'], { stdio: 'inherit' });
