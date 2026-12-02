import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const [src, out, shots] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(pathToFileURL(src).href, { waitUntil: 'load' });
await p.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true,
  displayHeaderFooter: true, headerTemplate: '<span></span>',
  footerTemplate: '<div style="width:100%;font:7.5pt Segoe UI,Arial,sans-serif;color:#8592a8;padding:0 16mm;display:flex;justify-content:space-between"><span>Digiinn360 · How the website protects itself</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>' });
await b.close();
