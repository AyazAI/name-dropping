// Can a text reader (Tesseract) read the shadows? node test/read.js [soft]
// Reads the shadow from straight above, without the trunk's part.
import { chromium } from 'playwright';
import { createWorker, PSM } from 'tesseract.js';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url)), soft = process.argv.includes('soft');
const ALL = 'Maya Ayaz Emma Noah Fatima Ali Sofia Lucas Zara Omar Aisha Hassan Olivia Liam Priya Arjun Yuki Kenji Chloe Hugo Ingrid Lars Amara Kofi Grace Jack Ruby Felix Oscar Nina Sana Bilal Hina Usman Maryam Daniel Sarah Peter Laura Thomas Julia David Elena Marco Paula Victor Wendy Xavier Quentin Bob Eve Zoe Max Kim Jo Alexander Charlotte Elizabeth Mohammed Benjamin'.split(' ');
const NAMES = soft ? ALL.filter((_, i) => i % 5 === 0) : ALL; // the wide sun is slow to draw without a graphics card
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const gap = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return d[a.length][b.length]; };

async function lane() {
  const page = await browser.newPage({ viewport: { width: 500, height: 300 } });
  page.on('pageerror', (e) => { throw e; });
  await page.goto(`file://${join(here, '..', 'index.html')}#name=Maya&city=Karachi&date=2026-12-23&blur=0&still`);
  await page.waitForFunction(() => window.nameDropping?.tree);
  await page.evaluate(() => {
    const n = window.nameDropping;
    const sunVector = (el, t) => [-Math.cos(el) * Math.cos(t), Math.sin(el), -Math.cos(el) * Math.sin(t)];
    // the letters as printed, at the same size and stretch
    window.plainPicture = () => {
      const { w, h, d } = n.mask, c = document.createElement('canvas'), H = 164, W = Math.round((w / h) * H);
      c.width = W + 60; c.height = 240;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, 240); g.fillStyle = '#000';
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x]) g.fillRect(30 + (x / h) * H, 38 + (y / h) * H, 1.5, 1.5);
      return c.toDataURL('image/png').split(',')[1];
    };
    window.shadowPicture = (minutes, soft) => {
      const s = n.day.at(n.best + minutes);
      n.scene.setGrow(2); n.scene.setSun(s.el, n.turnAt(s), soft ? 32 : 1);
      const { w, h, region: [x, z, hx, hz], at } = n.scene.readShadow();
      // leave out the shadow of the trunk: start at the first leaf
      const v = sunVector(s.el, n.turnAt(s)), first = Math.min(...n.tree.leaves.map(({ p }) => p[0] - v[0] * p[1] / v[1]));
      const c = document.createElement('canvas'), W = Math.round((hx / hz) * 90);
      c.width = W + 60; c.height = 240;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, 240);
      const im = g.getImageData(30, 30, W, 180);
      for (let j = 0; j < 180; j++) for (let i = 0; i < W; i++) {
        let v = 0;
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) v += at(Math.floor(((i + (a + 0.5) / 3) / W) * w), h - 1 - Math.floor(((j + (b + 0.5) / 3) / 180) * h));
        const k = x - hx + ((i + 0.5) / W) * 2 * hx < first ? 255 : 255 * (1 - Math.min(1, v / 9)), o = (j * W + i) * 4;
        im.data[o] = im.data[o + 1] = im.data[o + 2] = k; im.data[o + 3] = 255;
      }
      g.putImageData(im, 30, 30);
      return c.toDataURL('image/png').split(',')[1];
    };
  });
  const data = join(dirname(createRequire(import.meta.url).resolve('@tesseract.js-data/eng/package.json')), '4.0.0');
  const ocr = await createWorker('eng', 1, { langPath: data, cachePath: '/tmp', logger() {} });
  await ocr.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_WORD, tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ ' });
  const read = async (b64) => (await ocr.recognize(Buffer.from(b64, 'base64'))).data.text.replace(/[^A-Z]/g, '');
  return { page, ocr, read };
}

mkdirSync('/tmp/shadows', { recursive: true });
const shifts = process.argv.includes("one") ? [0] : soft || process.argv.includes('quick') ? [0] : [0, 10, 20, 30, 60], tally = shifts.map(() => ({ exact: 0, wrong: 0, scr: 0 }));
let letters = 0, control = 0;
const queue = [...NAMES];
await Promise.all(Array.from({ length: 4 }, async () => {
 const { page, ocr, read } = await lane();
 for (let name; (name = queue.shift());) {
  await page.evaluate(({ name, soft }) => { const n = window.nameDropping; n.state.name = name; n.state.soft = soft; n.build(); }, { name, soft });
  letters += name.length;
  const got = [];
  const plain = await read(await page.evaluate(() => window.plainPicture()));
  control += plain === name.toUpperCase();
  for (const [i, m] of shifts.entries()) {
    const pic = await page.evaluate(([m, soft]) => window.shadowPicture(-m, soft), [m, soft]);
    if (i === 0) writeFileSync(`/tmp/shadows/${name}${soft ? '-soft' : ''}.png`, Buffer.from(pic, 'base64'));
    const text = await read(pic), want = name.toUpperCase();
    tally[i].exact += text === want; tally[i].wrong += Math.min(name.length, gap(want, text)); got.push(text);
  }
  console.log(name.padEnd(10), `(${plain})`, got.join(' | '));
 }
 await ocr.terminate();
}));
console.log(`\n${NAMES.length} names, ${letters} letters${soft ? ', real-size sun' : ''}\nplain letters, as a control: ${control} names read exactly`);
shifts.forEach((m, i) => console.log(`${String(m).padStart(3)} min before: ${tally[i].exact} names read exactly, ${Math.round(100 - (100 * tally[i].wrong) / letters)}% of letters`));
await browser.close();
