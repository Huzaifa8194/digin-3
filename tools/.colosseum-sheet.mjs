import { chromium } from 'playwright';
import { readdirSync, readFileSync } from 'node:fs';
const [dir, out] = process.argv.slice(2);
const files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
const cells = files.map((f) => `<figure><img src="data:image/png;base64,${readFileSync(dir + '/' + f).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1800, height: 800 } });
await p.setContent(`<style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:6px}figure{margin:0}img{width:100%;display:block}figcaption{color:#ff0;font:12px monospace}</style>${cells}`);
await p.screenshot({ path: out, fullPage: true }); await b.close();
