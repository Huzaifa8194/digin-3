// Renders the 1200x630 share cards (Open Graph / X / LinkedIn / WhatsApp / Slack ...) for every
// public page into public/og/<name>.jpg.
//
//   npm run build && npx vite preview --host 127.0.0.1 --port 5211     (leave it running)
//   npm run og                     # or: node tools/render-og.mjs [baseUrl]
//
// Each card is a designed layout, not a raw screenshot: brand mark, page kicker, headline,
// one line of copy and the address, with the page's real hero visual (captured from the built
// page with its navigation and text hidden). Cards stay under 200 KB as JPEG, because WhatsApp
// drops preview images much larger than ~300 KB, and keep the headline in the left half so the
// card still reads when an app shows it small.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = (process.argv[2] || 'http://127.0.0.1:5211').replace(/\/$/, '');
const OUT = 'public/og';
const MAX_BYTES = 200 * 1024;
const RED = '#ff2b2b';
const BLUE = '#6f9bff';

// What to capture from each built page: viewport 1440x900, clip in CSS pixels.
const HIDE = `header, nav, h1, h2, p, button, .skip, #loader, [class*="loader"], [class*="btn"], [class*="kicker"],
  [class*="hud"], [class*="sound"], [class*="scroll"], [class*="cta"], [class*="tip"] { visibility: hidden !important; }`;
const CAPTURES = {
  home: { path: '/', wait: 6500, clip: { x: 640, y: 50, width: 800, height: 800 } },
  services: { path: '/services/', wait: 4500, clip: { x: 660, y: 70, width: 780, height: 760 } },
  about: { path: '/about/', wait: 3500, clip: { x: 800, y: 120, width: 610, height: 750 },
    css: '.ab-team__name, .ab-team__role, figcaption { visibility: hidden !important; } img { filter: grayscale(1) contrast(1.05) !important; }' },
  shadowad: { path: '/shadowad/', wait: 12000, clip: { x: 0, y: 0, width: 1440, height: 900 } },
  sysbastion: { path: '/sysbastion/?noloader=1', wait: 3500, clip: { x: 300, y: 170, width: 860, height: 730 },
    hide: '.nav, .headline, .hero p, .hero a, .clock { visibility: hidden !important; }' },
  'aegis-shield': { path: '/aegis-shield/', wait: 4500, clip: { x: 280, y: 100, width: 900, height: 740 } },
  darkintel360: { path: '/darkintel360/', wait: 4500, clip: { x: 0, y: 0, width: 1440, height: 900 } },
  aeronexus: { path: '/aeronexus/', wait: 4500, clip: { x: 260, y: 100, width: 1180, height: 800 } },
  colosseum: { path: '/colosseum/', wait: 7000, clip: { x: 300, y: 110, width: 1140, height: 790 },
    hide: '.hd, .map, .hero__in, .ld { visibility: hidden !important; }' },
};

// One entry per card. `visual` names a capture, a file under public/, or a built-in drawing.
const CARDS = [
  { name: 'home', route: '/', kicker: 'Cybersecurity & software · Islamabad', title: 'See risk from<br>every <em>angle.</em>',
    text: 'Penetration testing, compliance, managed security and our own in-house security products.', accent: RED, visual: 'cap:home', layout: 'panel' },
  { name: 'services', route: '/services/', kicker: '28 services in five steps', title: '<em>See the risk.</em><br><b>Stay ahead.</b>',
    text: 'Offensive security, GRC, SOC and managed security, infrastructure, data and application security.', accent: RED, visual: 'cap:services', layout: 'panel' },
  { name: 'products', route: '/products/', kicker: 'Our products', title: 'Seven tools.<br><b>Seven websites.</b>',
    text: 'Security products built by our team to test, defend, investigate and manage.', accent: BLUE, visual: 'mosaic', layout: 'panel' },
  { name: 'about', route: '/about/', kicker: 'About us · Islamabad, Pakistan', title: 'Meet the people<br>behind <em>Digiinn360.</em>',
    text: 'Nine disciplines, one team. We build security software, protect systems and train teams.', accent: RED, visual: 'cap:about', layout: 'panel' },
  { name: 'partners', route: '/partners/', kicker: 'Partner program', title: 'Bring Digiinn360<br><b>to your clients.</b>',
    text: 'Resell, run as a managed service, integrate or refer. Four ways to partner, one onboarding.', accent: BLUE, visual: 'partners', layout: 'panel' },
  { name: 'contact', route: '/contact/', kicker: 'Contact', title: 'Let’s talk about<br><b>your project.</b>',
    text: 'Tell us what you need to secure, build or improve. A person in our Islamabad office reads every message.', accent: BLUE, visual: 'contact', layout: 'panel' },
  { name: 'shadowad', route: '/shadowad/', kicker: 'shadowAD · Autonomous security testing', title: 'Autonomous testing,<br><em>a human in control.</em>',
    text: '52 specialist agents. Authorized assets only. Every step on screen, an evidenced report at the end.', accent: '#ffb02e', visual: 'cap:shadowad', layout: 'bleed' },
  { name: 'sysbastion', route: '/sysbastion/', kicker: 'SysBastion V1.4 · Windows 10 hardening', title: 'Deny by default.<br><em>Reversible by design.</em>',
    text: 'Closes 14 risky file types, 35 outbound tools and Office macros. Every change journaled, Restore all puts it back.', accent: '#c9ccff', visual: 'cap:sysbastion', layout: 'panel' },
  { name: 'aegis-shield', route: '/aegis-shield/', kicker: 'AEGIS-SHIELD · SIEM appliance', title: 'A SIEM in a box<br><em>that fits in one hand.</em>',
    text: 'Threat hunting and endpoint defence on the palm-sized Mi713, with detections mapped to MITRE ATT&CK.', accent: '#3fd6e6', visual: 'cap:aegis-shield', layout: 'panel' },
  { name: 'appsiege', route: '/appsiege/', kicker: 'AppSiege · Mobile app pentesting', title: 'Find it<br><em>before they do.</em>',
    text: 'Agentic penetration testing for Android APK and iOS IPA apps, each finding with evidence and the exact fix.', accent: '#9d7bff', visual: 'file:appsiege/media/report-still.webp', layout: 'panel' },
  { name: 'darkintel360', route: '/darkintel360/', kicker: 'DarkIntel360 · Dark web intelligence', title: 'Your data is being<br><em>traded in the dark.</em>',
    text: 'Seven modules, one console. Find what the dark web says about you before anyone acts on it.', accent: '#ff5c9a', visual: 'cap:darkintel360', layout: 'bleed' },
  { name: 'aeronexus', route: '/aeronexus/', kicker: 'AeroNexus · Android device management', title: 'It leaves your hand,<br><em>not your control.</em>',
    text: 'Kiosk mode, geofences, remote screen, Lost Mode and remote wipe for company Android fleets.', accent: '#3fe0a0', visual: 'cap:aeronexus', layout: 'panel' },
  { name: 'colosseum', route: '/colosseum/', kicker: 'Colosseum · Cyber range', title: 'Where cyber champions<br><em>are forged.</em>',
    text: 'CTFs, King of the Hill, premium labs and a training academy, with 200+ red and blue team challenges.', accent: '#b6f23a', visual: 'cap:colosseum', layout: 'bleed' },
];

const dataUri = (buf, type) => `data:${type};base64,${buf.toString('base64')}`;
const fileUri = (rel) => dataUri(readFileSync(join('public', rel)), rel.endsWith('.png') ? 'image/png' : rel.endsWith('.webp') ? 'image/webp' : 'image/jpeg');

function drawing(kind, accent) {
  if (kind === 'partners') {
    const ways = [['Resell', 'to your clients'], ['Run', 'as a managed service'], ['Integrate', 'into your platform'], ['Refer', 'introduce a client']];
    return `<div class="draw partners">
      <svg viewBox="0 0 560 560" aria-hidden="true"><g fill="none" stroke="rgba(255,255,255,.14)">
        <circle cx="280" cy="280" r="250"/><circle cx="280" cy="280" r="175"/><circle cx="280" cy="280" r="100" stroke="${accent}" stroke-opacity=".55"/></g>
        <g stroke="${accent}" stroke-opacity=".45" stroke-dasharray="4 6"><path d="M280 280 L110 130M280 280 L450 130M280 280 L110 430M280 280 L450 430"/></g></svg>
      <div class="hub"><img src="${fileUri('brand/digiinn360-light.png')}" alt=""></div>
      ${ways.map(([t, s], i) => `<div class="way w${i}"><b>${t}</b><span>${s}</span></div>`).join('')}
    </div>`;
  }
  if (kind === 'contact') {
    return `<div class="draw contact">
      <svg viewBox="0 0 560 560" aria-hidden="true"><g fill="none" stroke="rgba(255,255,255,.12)">
        <circle cx="280" cy="280" r="260"/><circle cx="280" cy="280" r="190"/><circle cx="280" cy="280" r="120"/><path d="M20 280H540M280 20V540"/></g>
        <circle cx="280" cy="280" r="9" fill="${accent}"/><circle cx="280" cy="280" r="26" fill="none" stroke="${accent}" stroke-opacity=".6"/></svg>
      <div class="coords">33.7215° N &nbsp; 73.0433° E</div>
      <div class="sheet">
        <div><span>Email</span><b>procurement@digiinn360.com</b></div>
        <div><span>Phone</span><b>+92 51 2748690</b></div>
        <div><span>Office</span><b>Sector F7, Islamabad</b></div>
      </div>
    </div>`;
  }
  throw new Error(kind);
}

function cardHtml(card, visuals) {
  const host = 'digiinn360.com' + (card.route === '/' ? '' : card.route.replace(/\/$/, ''));
  let visual;
  if (card.visual.startsWith('cap:')) visual = `<img class="vis" src="${visuals[card.visual.slice(4)]}" alt="">`;
  else if (card.visual.startsWith('file:')) visual = `<img class="vis shot" src="${fileUri(card.visual.slice(5))}" alt="">`;
  else if (card.visual === 'mosaic') {
    const tiles = ['shadowad', 'sysbastion', 'aegis-shield', 'appsiege', 'darkintel360', 'aeronexus']
      .map((n) => (n === 'appsiege' ? fileUri('appsiege/media/report-still.webp') : visuals[n]));
    visual = `<div class="mosaic">${tiles.map((t) => `<img src="${t}" alt="">`).join('')}</div>`;
  } else visual = drawing(card.visual, card.accent);

  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: Manrope; src: url(${base}/fonts/manrope/manrope-latin.woff2) format('woff2'); font-weight: 200 800; }
  @font-face { font-family: JBM; src: url(${base}/fonts/jetbrains-mono-400-normal.woff2) format('woff2'); }
  * { box-sizing: border-box; margin: 0; }
  html, body { width: 1200px; height: 630px; overflow: hidden; background: #03070f; }
  body { position: relative; font-family: Manrope, Arial, sans-serif; color: #fff; --a: ${card.accent}; }
  .glow { position: absolute; inset: 0; background: radial-gradient(900px 600px at 0% 100%, color-mix(in srgb, var(--a) 16%, transparent), transparent 60%); }
  .grid { position: absolute; inset: 0; background-image: linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px); background-size: 40px 40px; }
  .right { position: absolute; top: 0; right: 0; bottom: 0; width: 640px; overflow: hidden;
    -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 28%); }
  .vis { width: 100%; height: 100%; object-fit: cover; display: block; }
  .vis.shot { object-fit: contain; object-position: 100% 50%; transform: scale(1.18) translateX(70px); }
  .bleed .right { width: 100%; -webkit-mask-image: none; }
  .bleed .copy { width: 700px; }
  .bleed .right::after { content: ''; position: absolute; inset: 0;
    background: linear-gradient(90deg, rgba(3,7,15,.97) 0%, rgba(3,7,15,.9) 38%, rgba(3,7,15,.35) 70%, rgba(3,7,15,.1) 100%); }
  .copy { position: absolute; left: 64px; top: 58px; bottom: 54px; width: 640px; display: flex; flex-direction: column; }
  .kicker { font: 400 17px/1 JBM, monospace; letter-spacing: .06em; text-transform: uppercase; color: var(--a); display: flex; align-items: center; gap: 12px; }
  .kicker::before { content: ''; width: 26px; height: 2px; background: var(--a); }
  h1 { margin-top: 30px; font-size: 64px; line-height: 1.02; font-weight: 800; letter-spacing: -0.035em; text-wrap: balance; }
  h1 em { font-style: normal; color: var(--a); }
  h1 b { font-weight: 800; color: ${BLUE}; }
  .text { margin-top: 24px; font-size: 24px; line-height: 1.38; color: #b9c0cc; font-weight: 500; max-width: 560px; }
  .foot { margin-top: auto; display: flex; align-items: center; gap: 22px; }
  .foot img { height: 38px; width: auto; }
  .foot .url { font: 400 18px/1 JBM, monospace; color: #e8ebf0; padding: 10px 14px; border: 1px solid rgba(255,255,255,.18); border-radius: 999px; background: rgba(3,7,15,.55); }
  .bar { position: absolute; left: 0; top: 0; bottom: 0; width: 8px; background: var(--a); }
  .mosaic { position: absolute; inset: -40px -60px -40px 40px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; transform: rotate(-8deg); }
  .mosaic img { width: 100%; height: 100%; object-fit: cover; border-radius: 14px; border: 1px solid rgba(255,255,255,.14); }
  .draw { position: absolute; inset: 0; }
  .draw svg { position: absolute; left: 70px; top: 35px; width: 560px; height: 560px; }
  .partners .hub { position: absolute; left: 270px; top: 275px; width: 180px; height: 80px; display: grid; place-items: center; border-radius: 18px; background: #0b1220; border: 1px solid rgba(255,255,255,.18); }
  .partners .hub img { width: 140px; }
  .way { position: absolute; width: 200px; padding: 14px 18px; border-radius: 14px; background: rgba(11,18,32,.92); border: 1px solid rgba(255,255,255,.16); }
  .way b { display: block; font-size: 24px; } .way span { font-size: 16px; color: #9aa3b2; }
  .w0 { left: 110px; top: 90px; } .w1 { left: 420px; top: 90px; } .w2 { left: 110px; top: 470px; } .w3 { left: 420px; top: 470px; }
  .contact .coords { position: absolute; left: 255px; top: 330px; font: 400 15px JBM, monospace; color: var(--a); letter-spacing: .05em; }
  .contact .sheet { position: absolute; left: 230px; top: 380px; width: 380px; padding: 20px 24px; display: grid; gap: 12px; border-radius: 16px; background: rgba(11,18,32,.94); border: 1px solid rgba(255,255,255,.16); }
  .sheet span { display: block; font: 400 13px JBM, monospace; letter-spacing: .08em; text-transform: uppercase; color: #8892a3; }
  .sheet b { font-size: 21px; font-weight: 700; }
  </style></head><body class="${card.layout}">
  <div class="glow"></div><div class="grid"></div>
  <div class="right">${visual}</div>
  <div class="bar"></div>
  <div class="copy">
    <div class="kicker">${card.kicker}</div>
    <h1>${card.title}</h1>
    <p class="text">${card.text}</p>
    <div class="foot"><img src="${fileUri('brand/digiinn360-light.png')}" alt=""><span class="url">${host}</span></div>
  </div></body></html>`;
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'] });

// OG_ONLY=colosseum,products renders just those cards (and only the captures they use).
const ONLY = process.env.OG_ONLY ? new Set(process.env.OG_ONLY.split(',')) : null;
const cards = ONLY ? CARDS.filter((c) => ONLY.has(c.name)) : CARDS;
const MOSAIC = ['shadowad', 'sysbastion', 'aegis-shield', 'darkintel360', 'aeronexus'];
const needed = new Set(cards.flatMap((c) => (c.visual === 'mosaic' ? MOSAIC : c.visual.startsWith('cap:') ? [c.visual.slice(4)] : [])));

// 1. Capture the hero visuals.
const visuals = {};
for (const [name, c] of Object.entries(CAPTURES)) {
  if (ONLY && !needed.has(name)) continue;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto(base + c.path, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: (c.hide || HIDE) + (c.css || '') });
  await page.waitForTimeout(c.wait);
  visuals[name] = dataUri(await page.screenshot({ type: 'jpeg', quality: 92, clip: c.clip }), 'image/jpeg');
  console.log('captured', name);
  await page.close();
}

// 2. Compose the cards.
mkdirSync(OUT, { recursive: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(base + '/robots.txt');
for (const card of cards) {
  await page.setContent(cardHtml(card, visuals), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  let quality = 86, buf;
  do { buf = await page.screenshot({ type: 'jpeg', quality }); quality -= 6; } while (buf.length > MAX_BYTES && quality > 50);
  const file = join(OUT, `${card.name}.jpg`);
  writeFileSync(file, buf);
  console.log('wrote', file, Math.round(statSync(file).size / 1024) + ' KB');
}
await browser.close();
