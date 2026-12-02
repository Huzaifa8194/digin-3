// Renders the /aegis-shield material studies to public/aegis-shield/media/*.webp.
// Usage: `node tools/render-aegis-materials.mjs` (starts its own Vite server for the shader module).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', port: 5299, strictPort: false }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const out = join(process.cwd(), 'public/aegis-shield/media');
mkdirSync(out, { recursive: true });

const cool = [0.9, 0.95, 1.04], warm = [1.05, 1.0, 0.9], slate = [0.82, 0.88, 1.02], sand = [1.08, 1.02, 0.9], neutral = [1, 1, 1];
const P = (w, h) => ({ w, h });
// The gallery: twelve studies of the plate the product is named after, one eye, one light.
const specs = [
  ['study-01', P(800, 1000), { kind: 'perforated', light: [-0.6, 0.5], scale: 14, tone: 1.05, tint: cool, seed: 1.3 }],
  ['study-02', P(1000, 760), { kind: 'cells', light: [0.4, 0.7], scale: 9, tone: 1.1, tint: neutral, seed: 2.1, rot: 0.08 }],
  ['study-03', P(900, 900), { kind: 'hex', light: [-0.5, -0.4], scale: 7, tone: 1.15, tint: sand, seed: 3.7 }],
  ['study-04', P(800, 1100), { kind: 'louvres', light: [0.9, 0.1], scale: 11, tone: 1.0, tint: warm, seed: 4.2 }],
  ['study-05', P(1000, 750), { kind: 'rings', light: [0.3, 0.8], scale: 22, tone: 1.0, tint: slate, seed: 5.5 }],
  ['study-06', P(800, 1000), { kind: 'waves', light: [-0.7, 0.3], scale: 12, tone: 1.05, tint: neutral, seed: 6.1 }],
  ['study-07', P(1000, 1000), { kind: 'stone', light: [0.2, 0.6], scale: 6, tone: 1.1, tint: cool, seed: 7.9 }],
  ['study-08', P(800, 1000), { kind: 'cells', light: [-0.3, -0.8], scale: 5, tone: 1.0, tint: sand, seed: 8.4, rot: 0.785 }],
  ['study-09', P(1000, 760), { kind: 'perforated', light: [0.8, -0.2], scale: 26, tone: 1.1, tint: warm, seed: 9.2 }],
  ['study-10', P(800, 1060), { kind: 'hex', light: [0.6, 0.6], scale: 13, tone: 1.0, tint: slate, seed: 10.6 }],
  ['study-11', P(900, 900), { kind: 'waves', light: [0.1, -0.9], scale: 8, tone: 1.0, tint: warm, seed: 11.3, rot: 0.4 }],
  ['study-12', P(800, 1000), { kind: 'louvres', light: [-0.8, 0.4], scale: 6, tone: 1.05, tint: cool, seed: 12.8, rot: 1.5708 }],
  // Services: one tall plate per module.
  ['module-1', P(720, 1080), { kind: 'perforated', light: [-0.4, 0.7], scale: 10, tone: 1.05, tint: cool, seed: 21 }],
  ['module-2', P(720, 1080), { kind: 'louvres', light: [0.8, 0.3], scale: 8, tone: 1.0, tint: sand, seed: 22 }],
  ['module-3', P(720, 1080), { kind: 'hex', light: [-0.6, -0.3], scale: 6, tone: 1.1, tint: neutral, seed: 23 }],
  ['module-4', P(720, 1080), { kind: 'cells', light: [0.2, 0.9], scale: 6, tone: 1.0, tint: warm, seed: 24 }],
  ['module-5', P(720, 1080), { kind: 'rings', light: [0.6, -0.5], scale: 14, tone: 1.0, tint: slate, seed: 25 }],
  // The mechanism behind the plate (the door section), and the static chapter plates.
  ['mechanism', P(1600, 1000), { kind: 'rings', light: [-0.5, 0.6], scale: 30, tone: 0.95, tint: neutral, seed: 31 }],
  ['chapter-1', P(1600, 1000), { kind: 'waves', light: [-0.6, 0.45], scale: 14, tone: 0.9, tint: neutral, seed: 2.0 }],
  ['chapter-2', P(1600, 1000), { kind: 'cells', light: [0.35, 0.75], scale: 16, tone: 0.95, tint: neutral, seed: 1.0 }],
  ['chapter-3', P(1600, 1000), { kind: 'paper', light: [0, 1], scale: 70, tone: 1, tint: neutral, seed: 0.5 }],
  ['og', P(1200, 630), { kind: 'perforated', light: [-0.6, 0.5], scale: 16, tone: 1.0, tint: neutral, seed: 1.3 }],
];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
await page.goto(`${base}/tools/aegis-materials.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
for (const [name, size, params] of specs) {
  const url = await page.evaluate((spec) => window.renderMaterial(spec), { ...size, ...params, q: name === 'og' ? 0.9 : 0.8 });
  const buf = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(join(out, `${name}.webp`), buf);
  console.log(name, (buf.length / 1024).toFixed(0) + ' KB');
}
await browser.close();
await server.close();
