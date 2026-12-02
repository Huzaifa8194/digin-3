import { chromium } from 'playwright';
const sizes = [[1440, 900], [1280, 760], [1920, 1080], [1024, 768]];
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [w, h] of sizes) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto((process.argv[2] || 'http://localhost:5215') + '/', { waitUntil: 'load', timeout: 90000 });
  await p.waitForTimeout(4500);
  const m = await p.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left), Math.round(b.right), getComputedStyle(e).display]; };
    return { vh: innerHeight, hero: r('.hm-hero'), kicker: r('.hm-hero .dk-kicker'), title: r('.hm-hero__title'), foot: r('.hm-hero__foot'), bearings: r('.hm-bearings'), hint: r('.hm-hero__hint'), sound: r('[data-sound]'), motion: r('[data-motion]'), hud: r('.hm-hud') };
  });
  console.log(w + 'x' + h, JSON.stringify(m));
  await p.screenshot({ path: `.shots/hero-${w}.png` });
  await p.close();
}
await b.close();
