// Readability audit of the homepage: real scroll screenshots + computed type/contrast for text elements.
// usage: node tools/.home-read-audit.mjs [origin] [outdir] [w] [h]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const [origin = 'http://localhost:5215', out = '.shots/read', W = '1440', H = '900'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: +W < 600, hasTouch: +W < 600 });
await p.goto(origin + '/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(4500);
const total = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
let i = 0;
for (let y = 0; y <= total + 1; y += Math.round(+H * 0.8)) {
  await p.evaluate((y) => { const l = window.__lenis; if (l) l.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); }, y);
  await p.waitForTimeout(1400);
  await p.screenshot({ path: `${out}/s${String(i++).padStart(2, '0')}.png` });
}
// computed text metrics after everything revealed
const rows = await p.evaluate(() => {
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, bb] = m.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return { L: 0.2126 * r + 0.7152 * g + 0.0722 * bb, a: m[3] ?? 1 }; };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const a = (c.match(/[\d.]+/g) || [])[3]; if (c !== 'rgba(0, 0, 0, 0)' && (a === undefined || +a > 0.5)) return c; } return 'rgb(3, 7, 15)'; };
  const sel = 'main h1, main h2, main h3, main p, main li > span, main li > strong, main dt, main dd, main a, main .hm-card__sum, main .hm-card__name, main label, .hm-hud, .hm-tag__text';
  const seen = new Set(); const out = [];
  for (const el of document.querySelectorAll(sel)) {
    const t = (el.innerText || '').trim().replace(/\s+/g, ' ');
    if (!t || seen.has(el)) continue; seen.add(el);
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    const fg = lum(cs.color), bg = lum(bgOf(el));
    const L1 = Math.max(fg.L, bg.L), L2 = Math.min(fg.L, bg.L);
    const fs = parseFloat(cs.fontSize);
    const ch = r.width / (fs * 0.5);
    out.push({ cls: el.className?.baseVal ?? el.className, tag: el.tagName, text: t.slice(0, 50), fs, lh: cs.lineHeight, fw: cs.fontWeight, color: cs.color, opacity: cs.opacity, contrast: +((L1 + 0.05) / (L2 + 0.05)).toFixed(2), widthPx: Math.round(r.width), approxCh: Math.round(ch) });
  }
  return out;
});
writeFileSync(`${out}/metrics.json`, JSON.stringify(rows, null, 1));
const low = rows.filter((r) => r.contrast < 4.5 && r.fs < 24);
const small = rows.filter((r) => r.fs < 14);
const wide = rows.filter((r) => r.tag === 'P' && r.approxCh > 85);
console.log(JSON.stringify({ shots: i, total, lowContrast: low.map((r) => `${r.contrast} ${r.fs}px ${r.cls || r.tag}: ${r.text}`), small: small.map((r) => `${r.fs}px ${r.cls || r.tag}: ${r.text}`), wideMeasure: wide.map((r) => `${r.approxCh}ch ${r.cls || r.tag}: ${r.text}`) }, null, 1));
await b.close();
