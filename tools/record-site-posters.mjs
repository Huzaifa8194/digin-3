// Records the homepage's site windows: a ~10 s loop of each product website, captured from the real
// page (site-films/tools/capture.mjs: virtual clock, scripted scroll, real WebGL on the GPU) in
// three short passes, joined with hard cuts, encoded small for the web.
//
//   npm run dev  (or any server for the site)        then
//   node tools/record-site-posters.mjs [origin] [site,site,...]
//
// Writes public/home/sites/<site>.mp4 (800x600, H.264, no audio) and <site>.jpg (the poster, also
// the reduced-motion still). Frames go to .media/posters/rec/ and can be deleted afterwards.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const origin = (process.argv[2] || 'http://localhost:5215').replace(/\/$/, '');
const only = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const FPS = 25, W = 1440, H = 1080; // the size the scroll positions were scouted at
const REC = '.media/posters/rec', OUT = 'public/home/sites';

// Per site: three passes [fromY, toY, seconds] (px, or 'end'), and which pass + second is the poster.
// Chosen from contact sheets of each page scrolled top to bottom (.media/posters/sheet-<site>.jpg).
const SITES = {
  shadowad: { pass: [[0, 2320, 3.6], [11310, 13630, 3.4], [14200, 'end', 3]], poster: [0, 3.2] },
  'aegis-shield': { pass: [[260, 2070, 3.2], [2580, 5170, 3.4], [10330, 13950, 3.4]], poster: [0, 2] },
  appsiege: { pass: [[2490, 4800, 3.4], [6050, 8900, 3.4], [11930, 13890, 3]], poster: [0, 3.1] },
  aeronexus: { pass: [[0, 260, 2.4], [4700, 8240, 3], [12940, 20000, 3.6]], poster: [0, 1] },
  // no page scroll here: keys fly the probe in, then step the console's windows
  darkintel360: {
    pass: [{ dur: 11.6, from: 0.3, actions: [[1, 'ArrowDown'], ...[2, 2.4, 2.8, 3.2, 3.6, 4, 4.4, 4.8, 5.2].map((t) => [t, 'PageDown']), [7, 'ArrowRight'], [8.6, 'ArrowRight'], [10.2, 'ArrowRight']] }],
    poster: [0, 0.5],
  },
  sysbastion: { pass: [[0, 240, 2.4], [2320, 3170, 3], [7680, 8780, 3.2]], poster: [0, 1] },
  colosseum: { pass: [[0, 900, 2.6], [3950, 5080, 3], [18800, 'end', 3.2]], poster: [0, 0.5] },
};

const ffmpeg = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });

for (const [site, cfg] of Object.entries(SITES)) {
  if (only && !only.has(site)) continue;
  const frames = [];
  cfg.pass.forEach((pass, i) => {
    const out = path.join(REC, site, `p${i}`);
    fs.rmSync(out, { recursive: true, force: true });
    // [fromY, toY, seconds]: hold a beat on the first frame, glide, settle on the last.
    // { dur, actions, from?, frames? }: a page driven by keys rather than scroll (DarkIntel360);
    // actions are [seconds, key] pairs, `from` drops the frames before that second.
    const scripted = !Array.isArray(pass);
    const dur = scripted ? pass.dur : pass[2];
    const plan = {
      url: `${origin}/${site}/`, out, w: W, h: H, fps: FPS, warm: 1.5, settle: 9000, quality: 90, dur,
      scroll: scripted ? [[0, 0]] : [[0, pass[0]], [0.25, pass[0]], [dur - 0.35, pass[1]], [dur, pass[1]]],
      actions: scripted ? pass.actions.map(([t, key]) => ({ t, js: `dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true }))` })) : [],
      ...(scripted && pass.from ? { frames: Array.from({ length: Math.round((dur - pass.from) * FPS) }, (_, k) => Math.round(pass.from * FPS) + k) } : {}),
    };
    const planFile = path.join(REC, `${site}-p${i}.json`);
    fs.mkdirSync(path.dirname(planFile), { recursive: true });
    fs.writeFileSync(planFile, JSON.stringify(plan));
    console.log(`${site} pass ${i + 1}/${cfg.pass.length}`);
    execFileSync('node', ['site-films/tools/capture.mjs', planFile], { stdio: 'inherit' });
    frames.push(...fs.readdirSync(out).filter((f) => f.endsWith('.jpg')).sort().map((f) => path.resolve(out, f)));
  });
  fs.mkdirSync(OUT, { recursive: true });
  const list = path.join(REC, `${site}.txt`);
  fs.writeFileSync(list, frames.map((f) => `file '${f.replace(/\\/g, '/')}'\nduration ${1 / FPS}`).join('\n') + `\nfile '${frames.at(-1).replace(/\\/g, '/')}'\n`);
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=800:600:flags=lanczos,fps=${FPS},format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-profile:v', 'high', '-g', String(FPS * 2), '-movflags', '+faststart', '-an', path.join(OUT, `${site}.mp4`)]);
  const [pi, ps] = cfg.poster;
  const still = path.join(REC, site, `p${pi}`, `f${String(Math.round(ps * FPS)).padStart(5, '0')}.jpg`);
  ffmpeg(['-i', still, '-vf', 'scale=800:600:flags=lanczos', '-q:v', '4', path.join(OUT, `${site}.jpg`)]);
  const kb = (f) => Math.round(fs.statSync(path.join(OUT, f)).size / 1024);
  console.log(`wrote ${OUT}/${site}.mp4 ${kb(`${site}.mp4`)} KB, poster ${kb(`${site}.jpg`)} KB`);
}
