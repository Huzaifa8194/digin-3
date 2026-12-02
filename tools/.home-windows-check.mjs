// QA for the homepage site windows: lazy load, playback, hover speed, click-to-enter, reduced motion, phone.
// usage: node tools/.home-windows-check.mjs [origin] [outdir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [origin = 'http://localhost:5215', out = '.shots/windows'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errs = [];
const open = async (opts) => {
  const p = await b.newPage(opts);
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await p.goto(origin + '/', { waitUntil: 'load', timeout: 90000 });
  await p.waitForTimeout(4000);
  return p;
};
const to = (p, sel, off = 120) => p.evaluate(([s, o]) => { const el = document.querySelector(s); const y = el.getBoundingClientRect().top + scrollY - o; const l = window.__lenis; if (l) l.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); }, [sel, off]);

// 1. desktop: before scrolling, no video has a src (lazy); then each card plays when on screen
const p = await open({ viewport: { width: 1440, height: 900 } });
const before = await p.evaluate(() => [...document.querySelectorAll('video[data-site]')].filter((v) => v.getAttribute('src')).length);
const sites = await p.evaluate(() => [...document.querySelectorAll('video[data-site]')].map((v) => v.dataset.site));
const play = [];
for (const s of sites) {
  await to(p, `video[data-site="${s}"]`, 200);
  await p.waitForTimeout(2500);
  play.push(await p.evaluate((s) => { const v = document.querySelector(`video[data-site="${s}"]`); return { site: s, ready: v.readyState, t: +v.currentTime.toFixed(2), paused: v.paused, w: v.videoWidth }; }, s));
}
await to(p, '#protect .hm-cards', 140); await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/protect.png` });
await to(p, '#test .hm-cards', 140); await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/test.png` });
await to(p, '.hm-train__range', 160); await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/train.png` });
// hover: playback speeds up
const card = p.locator('a[data-card][href="/colosseum/"]');
await card.hover(); await p.waitForTimeout(700);
const rate = await p.evaluate(() => document.querySelector('video[data-site="colosseum"]').playbackRate);
await p.screenshot({ path: `${out}/hover.png` });
// click: the window grows to the full screen, then the browser lands on the site
await Promise.all([p.waitForURL('**/colosseum/', { timeout: 15000 }).catch(() => {}), (async () => { await card.click(); await p.waitForTimeout(380); await p.screenshot({ path: `${out}/enter-mid.png` }); })()]);
const landed = p.url();
await p.close();

// 2. reduced motion: posters only, nothing loads
const r = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await to(r, '#protect .hm-cards', 140); await r.waitForTimeout(1200);
const rmSrc = await r.evaluate(() => [...document.querySelectorAll('video[data-site]')].filter((v) => v.getAttribute('src')).length);
await r.screenshot({ path: `${out}/reduced.png` });
await r.close();

// 3. phone
const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await to(m, '#test .hm-cards', 100); await m.waitForTimeout(2500);
await m.screenshot({ path: `${out}/phone.png` });
const ov = await m.evaluate(() => document.documentElement.scrollWidth > innerWidth);
await m.close();

console.log(JSON.stringify({ srcBeforeScroll: before, play, hoverRate: rate, landed, reducedSrc: rmSrc, phoneOverflow: ov, errs }, null, 1));
await b.close();
