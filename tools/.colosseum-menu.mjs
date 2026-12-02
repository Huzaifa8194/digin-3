import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:5215/services/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
const btns = p.locator('header button[aria-controls]');
console.log('buttons', await btns.count());
for (let i = 0; i < await btns.count(); i++) { const l = await btns.nth(i).getAttribute('aria-label'); if (/product/i.test(l || '')) { await btns.nth(i).click(); break; } }
await p.waitForTimeout(800);
await p.screenshot({ path: process.argv[2] });
console.log(await p.locator('.mega-panel:not([hidden]) a[href="/products/#colosseum"]').count());
await b.close();
