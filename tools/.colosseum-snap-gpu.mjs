// usage: node snap.mjs <url> <outdir> [w] [h] [rm]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [url, out, W = '1440', H = '900', rm] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, reducedMotion: rm ? 'reduce' : 'no-preference' });
const errs = [];
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await p.goto(url, { waitUntil: 'networkidle' });
await p.screenshot({ path: `${out}/00-loader.png` });
await p.waitForTimeout(4200);
const total = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const stops = [0, 0.04, 0.09, 0.15, 0.2, 0.25, 0.3, 0.36, 0.42, 0.48, 0.55, 0.62, 0.7, 0.78, 0.85, 0.92, 1];
let i = 1;
for (const s of stops) {
  await p.evaluate((y) => { const l = window.__lenis; if (l) l.scrollTo(y, { immediate: true }); else scrollTo(0, y); }, Math.round(s * total));
  await p.waitForTimeout(1300);
  await p.screenshot({ path: `${out}/${String(i++).padStart(2, '0')}-${Math.round(s * 100)}.png` });
}
const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
console.log(JSON.stringify({ total, overflowX: ov, errs }, null, 1));
await b.close();
