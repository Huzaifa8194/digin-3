// QA: gates text timing on /colosseum/ and the two new homepage loops. Real GPU.
// usage: node tools/.colosseum-gates-home.mjs <origin> <outdir>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [origin = 'http://localhost:5215', out = '.shots/gates-home'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [];
const page = async (w, h) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  return p;
};

// 1. gates: for each gate, jump to its switch point and measure how long until the name and copy are fully in
const p = await page(1440, 900);
await p.goto(origin + '/colosseum/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(6500);
const sec = await p.evaluate(() => { const r = document.querySelector('#modules').getBoundingClientRect(); return { top: r.top + scrollY, h: r.height, vh: innerHeight }; });
const run = sec.h - sec.vh;
const timings = [];
for (let g = 0; g < 4; g++) {
  // just past the switch point for gate g, then sample opacity of the copy every 50 ms
  const gp = g === 0 ? 0.0 : (2 * g - 0.6) / 7 + 0.01;
  await p.evaluate((y) => window.__lenis.scrollTo(y, { immediate: true, force: true }), Math.round(sec.top + run * gp));
  const t = await p.evaluate(async (i) => {
    const el = document.querySelector(`[data-gate="${i}"]`);
    const t0 = performance.now(); let name = -1, copy = -1;
    while (performance.now() - t0 < 2500) {
      await new Promise((r) => requestAnimationFrame(r));
      const n = el.querySelector('.gate__name').getBoundingClientRect(), l = el.querySelector('.gate__lift').getBoundingClientRect();
      if (name < 0 && n.bottom <= l.bottom + 2) name = performance.now() - t0;
      if (copy < 0 && +getComputedStyle(el.querySelector('.gate__p')).opacity > 0.95) copy = performance.now() - t0;
      if (name >= 0 && copy >= 0) break;
    }
    return { gate: i, nameUpMs: Math.round(name), copyInMs: Math.round(copy), on: el.classList.contains('is-on') };
  }, g);
  timings.push(t);
  // and the held frame mid-way through the gate's hold
  const hold = g === 0 ? 0.5 / 7 : (2 * g + 0.5) / 7;
  await p.evaluate((y) => window.__lenis.scrollTo(y, { immediate: true, force: true }), Math.round(sec.top + run * hold));
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/gate-${g}.png` });
}
await p.close();

// 2. homepage: the two new cards, a few beats each
const h = await page(1440, 900);
await h.goto(origin + '/', { waitUntil: 'load', timeout: 90000 });
await h.waitForTimeout(3500);
for (const id of ['aeronexus', 'colosseum']) {
  const card = h.locator(`canvas[data-loop="${id}"]`).locator('xpath=ancestor::*[contains(@class,"hm-cards")][1]');
  await card.scrollIntoViewIfNeeded();
  await h.evaluate((sel) => { const el = document.querySelector(sel); const y = el.getBoundingClientRect().top + scrollY - 120; const l = window.__lenis; if (l) l.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); }, `canvas[data-loop="${id}"]`);
  for (let k = 0; k < 7; k++) {
    await h.waitForTimeout(950);
    await card.screenshot({ path: `${out}/home-${id}-${k}.png` });
  }
}
await h.screenshot({ path: `${out}/home-train.png` });
const ov = await h.evaluate(() => document.documentElement.scrollWidth > innerWidth);
await h.close();

// 3. phone width
const m = await page(390, 844);
await m.goto(origin + '/', { waitUntil: 'load', timeout: 90000 });
await m.waitForTimeout(2500);
await m.evaluate(() => { const el = document.querySelector('canvas[data-loop="aeronexus"]'); const y = el.getBoundingClientRect().top + scrollY - 200; const l = window.__lenis; if (l) l.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); });
await m.waitForTimeout(1500);
await m.screenshot({ path: `${out}/phone-aeronexus.png` });
const ovm = await m.evaluate(() => document.documentElement.scrollWidth > innerWidth);
await m.close();

console.log(JSON.stringify({ timings, overflowX: ov, overflowPhone: ovm, errs }, null, 1));
await b.close();
