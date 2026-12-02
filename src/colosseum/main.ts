import './style.css';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CustomEase } from 'gsap/CustomEase';
import { SplitText } from 'gsap/SplitText';
import * as THREE from 'three';
import { createArena, A, B, AA, AB, PICKS, type Pose } from './scene';

gsap.registerPlugin(ScrollTrigger, CustomEase, SplitText);
// the motion verb as a curve: a lift starts heavy, runs, and settles on its stop
CustomEase.create('lift', 'M0,0 C0.62,0 0.18,1 1,1');

const root = document.documentElement;
const RM = root.classList.contains('rm');
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const narrow = () => innerWidth < 760;
const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => [...el.querySelectorAll<T>(s)];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/* ------------------------------------------------------------------ camera keys */
type Key = { pos: [number, number, number]; tgt: [number, number, number]; fov?: number; shift?: number; lift?: number; floor?: number; cells?: number; lib?: number; gate?: number; koth?: number; glow?: number; lit?: number; sweep?: number; tint?: string; dawn?: number; ember?: number };
const sph = (az: number, el: number, d: number, ty: number): [number, number, number] => [d * Math.cos(el) * Math.cos(az), ty + d * Math.sin(el), d * Math.cos(el) * Math.sin(az)];
// Standing on the sand, looking out through gate i's passage
const gateKey = (i: number): Key => {
  const th = (i * Math.PI) / 2, c = Math.round(Math.cos(th)), s = Math.round(Math.sin(th));
  const ra = i % 2 ? AB : AA;
  // a little off axis, so the passage reads as depth, not a flat arch
  return { pos: [c * ra * 0.22 + s * 0.55, 0.78, s * ra * 0.22 - c * 0.55], tgt: [c * (ra + 0.9), 0.82, s * (ra + 0.9)], fov: 46, shift: 0.16, lift: 0.1, gate: i, sweep: 0.2, ember: 0.35 };
};
// Each chapter has its own light, and each colour means something: torch gold on the old stone,
// lime for the range itself (the hypogeum, the passages), red and blue for the teams in the stands,
// a sunrise as the stone section rises, and everything at once when you walk in at the end.
const GOLD = '#ffb25e', LIME = '#b6f23a', DAWN = '#ff9562';
const KEYS: Record<string, Key> = {
  plan0: { pos: [0, 40, 0.01], tgt: [0, 0, 0], fov: 36, shift: 0, gate: -2 },
  hero: { pos: sph(-0.9, 0.42, 21, 0.4), tgt: [0, 1.9, 0], fov: 38, shift: 0.16, lift: 0.2, gate: -2, sweep: 1, ember: 0.7, dawn: 0.5 },
  wall: { pos: sph(-0.5, 0.13, 15, 1.4), tgt: [0, 2.4, 0], fov: 40, shift: 0.1, gate: -2, sweep: 0.75, ember: 0.45 },
  g0: gateKey(0),
  // Dominion: above the hill, looking past it to Gate II, so the contest is in frame
  g1: { pos: [1.2, 2.6, -2.6], tgt: [0, 0.35, 1.2], fov: 50, shift: 0.2, lift: 0.14, gate: 1, koth: 1, sweep: 0.2, ember: 0.15 },
  g2: gateKey(2), g3: gateKey(3),
  pit: { pos: [5.8, 8, 6.6], tgt: [0, -0.6, 0], fov: 40, shift: -0.2, lift: 0.1, floor: 0.75, cells: 0.25, gate: -2, sweep: 0.3, tint: LIME, ember: 0.35 },
  under: { pos: [4.4, 2.3, 3.4], tgt: [-0.9, -1.7, -0.2], fov: 50, shift: -0.2, lift: 0.1, floor: 1, cells: 1, gate: -2, tint: LIME, ember: 0.6 },
  // pass 3: out of the pit like a lift. The camera rises nearly straight up over the open floor,
  // still looking down at the cells, so a fast scroll reads as a climb, not a swing.
  lift: { pos: [0.9, 15, 1.6], tgt: [-0.2, -1.2, 0], fov: 40, shift: 0.12, lift: 0.12, floor: 0.55, cells: 0.7, lib: 0.35, gate: -2, tint: LIME, ember: 0.3 },
  plan: { pos: [0, 40, 0.01], tgt: [0, 0, 0], fov: 36, shift: 0, lift: 0.26, lib: 1, gate: -2, tint: '#efe9dc', sweep: 0.15 },
  far: { pos: sph(0.7, 0.36, 34, 0), tgt: [0, 1, 0], fov: 36, shift: 0, gate: -2, glow: 0.5, sweep: 0.7, tint: DAWN, dawn: 1, ember: 0.25 },
  orbit: { pos: sph(0.82, 0.56, 38, 0.8), tgt: [0, -5.4, 0], fov: 36, shift: 0, lift: 0.1, gate: -2, glow: 0.75, sweep: 0.6, dawn: 0.55, ember: 0.4 },
  // the finale: outside Gate I, through its passage, onto the sand as the house lights up
  out: { pos: [18, 3.2, 1.4], tgt: [0, -2.6, 0], fov: 40, shift: 0, lift: 0.12, gate: 0, sweep: 0.9, dawn: 0.25, ember: 0.5 },
  thru: { pos: [7.3, 0.6, 0.06], tgt: [0, 0.8, 0], fov: 60, shift: 0, lift: 0.08, gate: 0, sweep: 0.3, tint: '#e4ff9c', ember: 0.4 },
  in: { pos: [2.4, 0.9, 0], tgt: [-6, 2.9, 0], fov: 64, shift: 0, lift: 0.04, gate: 0, lit: 1, sweep: 1, dawn: 0.45, ember: 1 },
};

const FK = ['px', 'py', 'pz', 'tx', 'ty', 'tz', 'fov', 'shift', 'lift', 'floor', 'cells', 'lib', 'gate', 'koth', 'glow', 'lit', 'sweep', 'tr', 'tg', 'tb', 'dawn', 'ember'] as const;
type FPose = Record<(typeof FK)[number], number>;
const tcol = new THREE.Color();
const toF = (k: Key): FPose => (tcol.set(k.tint ?? GOLD), { px: k.pos[0], py: k.pos[1], pz: k.pos[2], tx: k.tgt[0], ty: k.tgt[1], tz: k.tgt[2], fov: k.fov ?? 38, shift: k.shift ?? 0, lift: k.lift ?? 0, floor: k.floor ?? 0, cells: k.cells ?? 0, lib: k.lib ?? 0, gate: k.gate ?? -2, koth: k.koth ?? 0, glow: k.glow ?? 1, lit: k.lit ?? 0, sweep: k.sweep ?? 0.3, tr: tcol.r, tg: tcol.g, tb: tcol.b, dawn: k.dawn ?? 0, ember: k.ember ?? 0 });
// no allocation per frame: interpolate into a target object
const lerpInto = (o: FPose, a: FPose, b: FPose, t: number) => { for (const k of FK) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
const smooth = (t: number) => t * t * (3 - 2 * t);
const PLAN0 = toF(KEYS.plan0);

/* ------------------------------------------------------------------ the driver: c from scroll */
type Sec = { el: HTMLElement; keys: string[]; top: number; h: number; first: number };
const secs: Sec[] = $$<HTMLElement>('[data-sec]').map((el) => ({ el, keys: (el.dataset.cams || 'hero').split(','), top: 0, h: 0, first: 0 }));
let anchors: { y: number; pose: FPose }[] = [];
function measure() {
  const vh = innerHeight;
  anchors = [];
  for (const s of secs) {
    const r = s.el.getBoundingClientRect();
    s.top = r.top + scrollY_(); s.h = r.height; s.first = anchors.length;
    const n = s.keys.length, run = Math.max(0, s.h - vh);
    s.keys.forEach((k, i) => {
      const y = n === 1 ? s.top + run / 2 : s.top + (run * i) / (n - 1);
      anchors.push({ y: Math.max(0, y), pose: toF(KEYS[k]) });
    });
  }
  const st = $('[data-stands]');
  if (st) { const r = st.getBoundingClientRect(); stands.top = r.top + scrollY_(); stands.h = r.height; }
  if (countEl) countTop = countEl.getBoundingClientRect().top + scrollY_();
  for (const r of rises) r.top = r.el.getBoundingClientRect().top + scrollY_();
}
const curF = toF(KEYS.hero), introF = toF(KEYS.hero);
function poseAt(y: number): FPose {
  if (y <= anchors[0].y) return lerpInto(curF, anchors[0].pose, anchors[0].pose, 0);
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i], b = anchors[i + 1];
    if (y <= b.y) { const t = b.y > a.y ? (y - a.y) / (b.y - a.y) : 1; return lerpInto(curF, a.pose, b.pose, smooth(t)); }
  }
  const z = anchors[anchors.length - 1].pose;
  return lerpInto(curF, z, z, 0);
}
const local = (s: { top: number; h: number }, y: number) => clamp01((y - s.top) / Math.max(1, s.h - innerHeight));
const stands = { top: 0, h: 1 };

/* ------------------------------------------------------------------ GL */
let arena: ReturnType<typeof createArena> | null = null;
const canvas = $<HTMLCanvasElement>('[data-gl]')!;
try { arena = createArena(canvas); } catch { root.classList.add('no-gl'); }
const pose: Pose = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 38, shift: 0, lift: 0, floor: 0, cells: 0, lib: 0, gate: -2, koth: 0, glow: 1, run: 1, lit: 0, sweep: 1, tint: new THREE.Color(GOLD), dawn: 0, ember: 0 };
const applyPose = (f: FPose) => {
  pose.pos.set(f.px, f.py, f.pz); pose.tgt.set(f.tx, f.ty, f.tz);
  const n = narrow();
  pose.fov = f.fov; pose.shift = n ? 0 : f.shift; pose.lift = n ? f.lift : 0;
  pose.floor = f.floor; pose.cells = f.cells; pose.lib = f.lib; pose.gate = f.gate; pose.koth = f.koth; pose.glow = f.glow;
  pose.lit = f.lit; pose.sweep = f.sweep; pose.tint.setRGB(f.tr, f.tg, f.tb); pose.dawn = f.dawn; pose.ember = f.ember;
};

/* ------------------------------------------------------------------ scroll */
let scrollFn: () => number = () => scrollY;
function scrollY_() { return scrollFn(); }
const lenis = RM ? null : new Lenis({ lerp: 0.11, wheelMultiplier: 0.95 });
if (lenis) {
  scrollFn = () => lenis.scroll;
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
  if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis }).__lenis = lenis;
}
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href')!;
  const target = id === '#content' ? document.body : $(id);
  if (!target) return;
  e.preventDefault();
  if (lenis) lenis.scrollTo(target as HTMLElement, { duration: 1.6, easing: (t: number) => 1 - Math.pow(1 - t, 4) });
  else (target as HTMLElement).scrollIntoView();
  if (id !== '#content') (target as HTMLElement).setAttribute('tabindex', '-1'), (target as HTMLElement).focus({ preventScroll: true });
}));

/* ------------------------------------------------------------------ idle input */
const idle = { x: 0, y: 0, ax: 0, ay: 0 };
if (fine && !RM) addEventListener('pointermove', (e) => { idle.ax = e.clientX / innerWidth - 0.5; idle.ay = e.clientY / innerHeight - 0.5; }, { passive: true });

/* ------------------------------------------------------------------ DOM bound to the driver */
const sec = (id: string) => secs.find((s) => s.el.dataset.sec === id)!;
const gatesSec = sec('modules'), secureSec = sec('secure'), enterSec = sec('enter'), introSec = sec('platform'), whoSec = sec('who');
const gateEls = $$('[data-gate]');
const gateNum = $('[data-gate-num]')!;
const gateBar = $('[data-gate-bar]')!;
const gateTicks = $$('[data-gate-tick]');
const factsEl = $('[data-facts]')!;
const enterEl = enterSec.el;
const mapCam = $<SVGCircleElement>('[data-map-cam]')!;
const mapLabel = $('[data-map-label]')!;
const mapGates = $$<SVGCircleElement>('[data-mg]');
const navLinks = $$<HTMLAnchorElement>('[data-nav]');
const ROMAN = ['I', 'II', 'III', 'IV'];
const countEl = $('[data-count]');
let countTop = 0, counted = RM || !countEl;

// intro: words light up as you read down
const words: HTMLElement[] = [];
const wordOp: number[] = [];
$$('[data-words]').forEach((p) => {
  const text = p.textContent || '';
  p.setAttribute('aria-label', text);
  p.textContent = '';
  text.split(' ').forEach((w, i, all) => {
    const s = document.createElement('span');
    s.className = 'w'; s.setAttribute('aria-hidden', 'true'); s.textContent = w;
    p.appendChild(s);
    if (i < all.length - 1) p.appendChild(document.createTextNode(' '));
    words.push(s); wordOp.push(-1);
  });
});

let lastGate = -1, lastFacts = -1, lastTheme = '', lastLabel = '', lastNav = '', gateT0 = -9, clock = 0, lastBar = -1;
let lastY = 0, away = false, stoneFull = false, enterOpen = false, enterNear = false, scrolled = false, inSecure = false;
function syncDom(y: number) {
  const vh = innerHeight, mid = y + vh * 0.5;
  const dy = y - lastY;
  if (Math.abs(dy) > 2) {
    const want = dy > 0 && y > vh * 0.6 && !document.activeElement?.closest('.hd');
    if (want !== away) { root.classList.toggle('hd-away', want); away = want; }
    lastY = y;
  }
  if ((y > 40) !== scrolled) { scrolled = y > 40; root.classList.toggle('scrolled', scrolled); }
  // gates: the arch lights, light runs down the passage, the module rises through the floor line
  // The camera holds on each gate (keys g0,g0,g1,g1,...: hold, travel, hold). The text switches a
  // little before the travel's midpoint, so it is already rising when the camera arrives.
  const gp = local(gatesSec, y);
  const gi = Math.min(3, Math.max(0, Math.floor((gp * 7 + 0.6) / 2)));
  const inGates = y + vh * 0.5 > gatesSec.top && y < gatesSec.top + gatesSec.h - vh * 0.5;
  const want = inGates ? gi : -1;
  if (want !== lastGate) {
    gateEls.forEach((g, i) => g.classList.toggle('is-on', i === want));
    if (want >= 0) { gateNum.textContent = `Gate ${ROMAN[want]}`; gateT0 = clock; }
    mapGates.forEach((m, i) => m.classList.toggle('on', i === want));
    gateTicks.forEach((m, i) => m.classList.toggle('on', i <= want));
    lastGate = want;
  }
  const bar = Math.round(gp * 400) / 400;
  if (bar !== lastBar) { gateBar.style.scale = `${bar} 1`; lastBar = bar; }
  pose.run = RM ? 1 : (clock - gateT0) / 0.9;
  // facts: four steps, then a fifth where the visitor names a team and raises its cell
  const fp = local(secureSec, y);
  const fi = Math.min(5, Math.floor(fp * 6.2));
  if (fi !== lastFacts) { factsEl.dataset.on = String(fi); secureSec.el.classList.toggle('is-try', fi >= 5); lastFacts = fi; }
  inSecure = y + vh > secureSec.top && y < secureSec.top + secureSec.h;
  // intro words
  if (words.length) {
    const ip = clamp01((y - (introSec.top - vh * 0.55)) / (introSec.h * 0.7));
    const lit = ip * words.length * 1.15;
    for (let i = 0; i < words.length; i++) {
      const o = Math.round(Math.min(1, Math.max(0.16, lit - i)) * 50) / 50;
      if (o !== wordOp[i]) { words[i].style.opacity = String(o); wordOp[i] = o; }
    }
  }
  // 200+ counts up once, when the number comes into view (real figure from the brochure)
  if (!counted && y + vh * 0.85 > countTop) {
    counted = true;
    const o = { v: 0 };
    gsap.to(o, { v: 200, duration: 1.6, ease: 'expo.out', onUpdate: () => { countEl!.textContent = String(Math.round(o.v)); } });
  }
  // the finale: the light runs down Gate I's passage ahead of you, the house comes up as you
  // reach the sand, and the invitation rises from the arena floor
  const ep = local(enterSec, y);
  if (!RM && y + vh > enterSec.top) pose.run = Math.min(1, ep * 2.1);
  // the question rises as soon as you stand at the gate; the answer once you are on the sand
  const near = y > enterSec.top - vh * 0.25;
  if (near !== enterNear) { enterEl.classList.toggle('is-near', near); enterNear = near; }
  const open = ep > 0.62 || enterEl.matches(':focus-within');
  if (open !== enterOpen) { enterEl.classList.toggle('is-open', open); enterOpen = open; }
  // the stone section covers the screen: the scene can rest
  const full = y >= whoSec.top + 2 && y + vh <= whoSec.top + whoSec.h - 2;
  if (full !== stoneFull) { root.classList.toggle('stone-full', full); stoneFull = full; }
  // theme, current chapter label, nav
  let cur = secs[0];
  for (const s of secs) if (mid >= s.top) cur = s;
  const theme = cur.el.dataset.theme || 'night';
  if (theme !== lastTheme) { root.dataset.theme = theme; lastTheme = theme; }
  const label = cur.el.dataset.label || '';
  if (label !== lastLabel) { mapLabel.textContent = label; lastLabel = label; }
  const navId = ({ platform: 'platform', modules: 'platform', secure: 'secure', library: 'library', run: 'run' } as Record<string, string>)[cur.el.dataset.sec || ''] || '';
  if (navId !== lastNav) { navLinks.forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === navId)); lastNav = navId; }
}

/* ------------------------------------------------------------------ the hypogeum: name a team, raise its cell */
// Every team gets a dedicated, isolated network and its own instance. The visitor names a team and
// watches its cell rise from the pit on a lift, labelled with its own network. The addresses are
// examples; what matters is that no two cells share one.
const TEAM_COLS = ['#b6f23a', '#ff5f57', '#4fd8f0', '#efe9dc'];
const cellForm = $<HTMLFormElement>('[data-cellform]');
const cellInput = $<HTMLInputElement>('[data-cf-input]');
const cellList = $('[data-cells]');
const cellErr = $('[data-cf-err]');
const cellStatus = $('[data-cf-status]');
const tagsEl = $('[data-ctags]');
const secureStick = $('.secure__stick');
type Team = { name: string; net: string; slot: number; row: HTMLElement; tag: HTMLElement };
const teams: (Team | null)[] = Array.from({ length: PICKS }, () => null);
let nextSlot = 0, netN = 11, tagsOn = false;
const tagEls: HTMLElement[] = [];
if (tagsEl) for (let i = 0; i < PICKS; i++) { const s = document.createElement('span'); s.className = 'ctag'; tagsEl.appendChild(s); tagEls.push(s); }
function raiseCell(raw: string) {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
  if (!name) { cellErr!.hidden = false; cellInput!.setAttribute('aria-invalid', 'true'); cellInput!.focus(); return; }
  cellErr!.hidden = true; cellInput!.removeAttribute('aria-invalid');
  const slot = nextSlot % PICKS; nextSlot++;
  const old = teams[slot];
  if (old) old.row.remove();
  const net = `10.20.${netN}.0/24`; netN = netN >= 250 ? 11 : netN + 1;
  const col = TEAM_COLS[slot % TEAM_COLS.length];
  const row = document.createElement('li');
  row.style.setProperty('--c', col);
  row.innerHTML = '<i aria-hidden="true"></i><b></b><span class="mono"></span><span class="cells__iso">Isolated</span>';
  row.querySelector('b')!.textContent = name;
  row.querySelector('.mono')!.textContent = net;
  cellList!.prepend(row);
  const tag = tagEls[slot];
  tag.style.setProperty('--c', col);
  tag.innerHTML = '<b></b><span class="mono"></span>';
  tag.querySelector('b')!.textContent = name;
  tag.querySelector('.mono')!.textContent = net;
  tag.classList.remove('is-up'); void tag.offsetWidth; tag.classList.add('is-up');
  teams[slot] = { name, net, slot, row, tag };
  arena?.pick(slot, clock, col);
  cellStatus!.textContent = `${name} has its own cell on network ${net}, isolated from every other team.`;
  cellInput!.value = '';
  if (!RM) gsap.fromTo(row, { clipPath: 'inset(0 0 100% 0)', y: 10 }, { clipPath: 'inset(0 0 0% 0)', y: 0, duration: 0.6, ease: 'lift', clearProps: 'clipPath' });
}
if (cellForm && cellInput) {
  cellForm.addEventListener('submit', (e) => { e.preventDefault(); raiseCell(cellInput.value); });
  cellInput.addEventListener('input', () => { if (!cellErr!.hidden && cellInput.value.trim()) { cellErr!.hidden = true; cellInput.removeAttribute('aria-invalid'); } });
  // keyboard: tabbing into the console takes the camera to the open pit, where the cells rise
  cellForm.addEventListener('focusin', () => {
    if (!lenis || lastFacts >= 5) return;
    lenis.scrollTo(secureSec.top + (secureSec.h - innerHeight) * 0.9, { duration: 0.9, easing: (t: number) => 1 - Math.pow(1 - t, 4) });
  });
}
function placeTags() {
  if (!arena || !tagsEl) return;
  const show = inSecure && pose.cells > 0.35;
  if (show !== tagsOn) { tagsEl.classList.toggle('is-on', show); tagsOn = show; }
  if (!show) return;
  const top = secureStick ? secureStick.getBoundingClientRect().top : 0;
  for (let i = 0; i < PICKS; i++) {
    if (!teams[i]) continue;
    const p = arena.pickPoint(i);
    tagEls[i].style.translate = p.z > 1 ? '-999px 0' : `${p.x.toFixed(1)}px ${(p.y - top).toFixed(1)}px`;
  }
}

/* ------------------------------------------------------------------ the stands: each domain lights its wedge */
const domainBtns = $$<HTMLButtonElement>('[data-w]');
const names = domainBtns.map((b) => b.dataset.short || b.textContent || '');
const standsEl = $('[data-stands]')!;
const stageEl = $('.stands__stage', standsEl)!;
const arenaEl = $('[data-arena]')!;
const arenaT = $('[data-arena-t]')!;
const arenaSide = $('[data-arena-side]')!;
const leader = $<SVGSVGElement>('[data-leader]')!;
const leaderPath = $<SVGPathElement>('path', leader)!;
const leaderDot = $<SVGCircleElement>('circle', leader)!;
let arenaOff = false, hi = -1, hover = -1, pinned = -1, lastTouch = -9, lastScrollAt = -9, lastHi = -2, lastLibY = 0, libOn = false;
const setHover = (i: number) => { hover = i; lastTouch = clock; };
domainBtns.forEach((b) => {
  const i = Number(b.dataset.w);
  b.setAttribute('aria-pressed', 'false');
  if (fine) { b.addEventListener('pointerenter', () => setHover(i)); b.addEventListener('pointerleave', () => setHover(-1)); }
  b.addEventListener('focus', () => { if (b.matches(':focus-visible')) setHover(i); });
  b.addEventListener('blur', () => setHover(-1));
  b.addEventListener('click', () => {
    pinned = pinned === i ? -1 : i; lastTouch = clock;
    domainBtns.forEach((o) => o.setAttribute('aria-pressed', String(Number(o.dataset.w) === pinned)));
  });
});
let nameTl: gsap.core.Timeline | null = null;
function showName(i: number) {
  const text = i >= 0 ? names[i] : '';
  const side = i < 0 ? '' : i < 14 ? `Red team · ${String(i + 1).padStart(2, '0')} / 14` : `Blue team · ${String(i - 13).padStart(2, '0')} / 11`;
  arenaEl.dataset.side = leader.dataset.side = i < 0 ? '' : i < 14 ? 'red' : 'blue';
  const busy = !!nameTl && nameTl.isActive();
  nameTl?.kill();
  if (RM) { arenaT.textContent = text; arenaSide.textContent = side; return; }
  if (busy) {
    // changes in quick succession (scrolling through the stands): skip the sink, just rise
    arenaT.textContent = text; arenaSide.textContent = side;
    nameTl = gsap.timeline().fromTo(arenaT, { yPercent: 55 }, { yPercent: 0, duration: 0.35, ease: 'expo.out' });
    gsap.fromTo(leaderPath, { strokeDashoffset: 0.6 }, { strokeDashoffset: 0, duration: 0.3, ease: 'expo.out', overwrite: true });
    return;
  }
  // the old name sinks below the floor line (fast), the new one rises through it (slower)
  nameTl = gsap.timeline()
    .to(arenaT, { yPercent: 108, duration: 0.18, ease: 'power2.in' })
    .add(() => { arenaT.textContent = text; arenaSide.textContent = side; })
    .fromTo(arenaT, { yPercent: 108 }, { yPercent: 0, duration: 0.55, ease: 'lift' });
  // the leader line redraws from the list to the wedge
  gsap.fromTo(leaderPath, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: 'expo.out', overwrite: true });
}
function syncLib(y: number) {
  const vh = innerHeight;
  const sp = clamp01((y - stands.top) / Math.max(1, stands.h - vh));
  const stuck = y >= stands.top - vh * 0.15 && y <= stands.top + stands.h - vh * 0.6;
  libOn = stuck;
  if (Math.abs(y - lastLibY) > 1) { lastLibY = y; if (stuck) lastScrollAt = clock; }
  const at = Math.min(24, Math.floor(sp * 25));
  let want = -1;
  if (stuck) {
    if (hover >= 0) want = hover;
    else if (pinned >= 0) want = pinned;
    else if (clock - lastTouch < 2.2) want = hi >= 0 ? hi : at;
    else if (clock - lastScrollAt < 2.6) want = at; // scrolling sweeps the stands, then it rests a beat
    else want = (at + 1 + Math.floor((clock - lastScrollAt - 2.6) / 2.2)) % 25; // idle: the light moves round the stands
  }
  hi = want;
  if (hi !== lastHi) {
    domainBtns.forEach((b) => b.classList.toggle('is-hi', Number(b.dataset.w) === hi));
    standsEl.classList.toggle('has-hi', hi >= 0);
    showName(hi);
    lastHi = hi;
  }
}
function placeLib() {
  if (!arena || hi < 0 || !libOn) return;
  const r = stageEl.getBoundingClientRect();
  const a = arena.arenaBox();
  arenaEl.style.translate = `${(a.x - r.left).toFixed(1)}px ${(a.y - r.top).toFixed(1)}px`;
  arenaEl.style.setProperty('--rx', `${a.rx.toFixed(0)}px`);
  if (narrow()) {
    // phones: the name only lives on the sand while the bowl is in its window above the tokens
    const off = a.y - r.top > r.height * 0.46 || a.y - r.top < 0;
    if (off !== arenaOff) { arenaEl.classList.toggle('is-off', off); arenaOff = off; }
    return;
  }
  const btn = domainBtns[hi], br = btn.getBoundingClientRect();
  const red = hi < 14;
  const w = arena.wedgePoint(hi);
  const bx = (red ? br.right + 10 : br.left - 10) - r.left, by = br.top + br.height / 2 - r.top;
  const wx = w.x - r.left, wy = w.y - r.top;
  const ex = bx + (wx - bx) * 0.42;
  leaderPath.setAttribute('d', `M${bx.toFixed(1)} ${by.toFixed(1)}H${ex.toFixed(1)}L${wx.toFixed(1)} ${wy.toFixed(1)}`);
  leaderDot.setAttribute('cx', wx.toFixed(1)); leaderDot.setAttribute('cy', wy.toFixed(1));
}

/* ------------------------------------------------------------------ shine: light runs across display type once, as it lands */
function shine(els: Element[] | NodeListOf<Element>, delay = 0) {
  if (RM) return;
  gsap.fromTo(els, { backgroundPositionX: '100%' }, { backgroundPositionX: '0%', duration: 1.5, ease: 'power2.inOut', delay, stagger: 0.12 });
}

/* ------------------------------------------------------------------ entrances: one per container, in the verb */
// Section headings rise line by line through their own floor (a mask), the lead line travels
// furthest and first, the gaps shrink so the group reads as one lift, not a queue.
const lineDelay = (i: number) => [0, 0.09, 0.15, 0.19][i] ?? 0.19 + (i - 3) * 0.03;
if (!RM) $$('[data-lines]').forEach((el) => {
  let done = false;
  const split = SplitText.create(el, {
    type: 'lines', mask: 'lines', linesClass: 'sh', autoSplit: true, aria: 'auto',
    onSplit: (self) => { gsap.set(self.lines, { yPercent: done ? 0 : 110 }); },
  });
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect(); done = true;
    split.lines.forEach((l, i) => gsap.to(l, { yPercent: 0, duration: 1.05 - i * 0.06, delay: lineDelay(i), ease: 'lift' }));
    shine(split.lines, 0.75);
  }, { rootMargin: '0px 0px -18% 0px' });
  io.observe(el);
});
// rows and tokens rise through their own top rule as they arrive. Driven from the scroll driver,
// not an IntersectionObserver: Chrome counts a target clipped to nothing as not intersecting.
const rises = $$('[data-rise], [data-stagger]').map((el) => ({ el, top: 0, done: false }));
if (RM) rises.forEach((r) => { r.el.classList.add('is-in', 'done'); r.done = true; });
function syncRises(y: number) {
  const line = y + innerHeight * 0.88;
  for (const r of rises) {
    if (r.done || line < r.top) continue;
    r.done = true; r.el.classList.add('is-in');
    setTimeout(() => r.el.classList.add('done'), 1800); // entrance delays stop applying to hovers
  }
}

/* ------------------------------------------------------------------ pointer light: rims on buttons, sheen on the tokens */
// The pointer is a torch: a lit rim follows it round the pill, and the bone tokens catch it.
// Variables are set on the element that uses them, never on a parent.
if (fine && !RM) {
  $$<HTMLElement>('.btn').forEach((b) => b.addEventListener('pointermove', (e) => {
    const r = b.getBoundingClientRect();
    b.style.setProperty('--bx', `${(e.clientX - r.left).toFixed(0)}px`); b.style.setProperty('--by', `${(e.clientY - r.top).toFixed(0)}px`);
  }));
}

/* ------------------------------------------------------------------ tesserae: the token lifts off its plinth */
if (fine && !RM) $$<HTMLElement>('[data-tilt]').forEach((el) => {
  const coin = $<HTMLElement>('.tes__coin', el)!;
  const rx = gsap.quickTo(coin, 'rotationX', { duration: 0.6, ease: 'power3.out' });
  const ry = gsap.quickTo(coin, 'rotationY', { duration: 0.6, ease: 'power3.out' });
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    ry((u - 0.5) * 24); rx(-(v - 0.5) * 18);
    const c = coin.getBoundingClientRect();
    coin.style.setProperty('--mx', `${(((e.clientX - c.left) / c.width) * 100).toFixed(1)}%`);
    coin.style.setProperty('--my', `${(((e.clientY - c.top) / c.height) * 100).toFixed(1)}%`);
  });
  el.addEventListener('pointerleave', () => { rx(0); ry(0); coin.style.removeProperty('--mx'); coin.style.removeProperty('--my'); });
});

/* ------------------------------------------------------------------ tesserae name their gate */
// Pointing at (or focusing) a token lights its gate in the building behind: the arch comes up,
// light runs down the passage. Leaving fades it out faster than it came in.
const runSec = secs.find((s) => s.el.dataset.sec === 'run')!;
const tesEls = $$<HTMLElement>('.tes');
const tesMap = $('[data-map-label]');
let tesIdx = -1, tesShown = -1, tesG = 0, tesT0 = -9;
const tesPick = (i: number) => {
  if (i === tesIdx) return;
  tesIdx = i;
  if (i >= 0) { if (i !== tesShown || tesG < 0.05) tesT0 = clock; tesShown = i; }
  tesEls.forEach((el, k) => el.classList.toggle('is-gate', k === i));
  if (i < 0) lastLabel = '';
};
tesEls.forEach((el, i) => {
  const a = $<HTMLAnchorElement>('a', el)!;
  el.addEventListener('pointerenter', () => tesPick(i));
  el.addEventListener('pointerleave', () => tesPick(-1));
  a.addEventListener('focus', () => tesPick(i));
  a.addEventListener('blur', () => tesPick(-1));
});
function syncTes(y: number) {
  const inRun = y + innerHeight * 0.6 > runSec.top && y < runSec.top + runSec.h - innerHeight * 0.4;
  if (!inRun && tesIdx >= 0) tesPick(-1);
  const want = tesIdx >= 0 ? 1 : 0;
  tesG += (want - tesG) * (want ? 0.08 : 0.16);
  if (tesShown < 0 || tesG < 0.004 || RM) { pose.gain = 1; return; }
  pose.gate = tesShown;
  pose.gain = tesG;
  pose.run = (clock - tesT0) / 1.3;
  if (tesMap && tesIdx >= 0) tesMap.textContent = `Gate ${ROMAN[tesShown]}`;
}

/* ------------------------------------------------------------------ loader: I to LXXX with real progress */
const toRoman = (n: number) => {
  const m: [number, string][] = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = ''; for (const [v, r] of m) while (n >= v) { s += r; n -= v; } return s || 'I';
};
const loader = $('[data-loader]')!;
const ldPlan = $<SVGSVGElement>('.ld__plan', loader)!;
const ticksG = $('[data-ld-ticks]')!;
const ldNum = $('[data-ld-num]')!;
const ticks: SVGLineElement[] = [];
for (let i = 0; i < 80; i++) {
  const t = (i / 80) * Math.PI * 2;
  const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  l.setAttribute('x1', String(Math.cos(t) * 94)); l.setAttribute('y1', String(Math.sin(t) * 78));
  l.setAttribute('x2', String(Math.cos(t) * 102)); l.setAttribute('y2', String(Math.sin(t) * 85));
  ticksG.appendChild(l); ticks.push(l);
}

const mapTicks = $('[data-map-ticks]');
if (mapTicks) for (let i = 0; i < 80; i++) {
  const t = (i / 80) * Math.PI * 2, l = document.createElementNS('http://www.w3.org/2000/svg', 'line'), k = i % 20 === 0 ? 1.13 : 1.07;
  l.setAttribute('x1', (Math.cos(t) * 52).toFixed(2)); l.setAttribute('y1', (Math.sin(t) * 43).toFixed(2));
  l.setAttribute('x2', (Math.cos(t) * 52 * k).toFixed(2)); l.setAttribute('y2', (Math.sin(t) * 43 * k).toFixed(2));
  mapTicks.appendChild(l);
}

const intro = { v: RM ? 1 : 0 };
let mapX = '', mapY = '';
function tick(t: number) {
  clock = t;
  const y = scrollY_();
  let fp = poseAt(y);
  if (intro.v < 1) fp = lerpInto(introF, PLAN0, fp, intro.v);
  idle.x += (idle.ax - idle.x) * 0.04; idle.y += (idle.ay - idle.y) * 0.04;
  applyPose(fp);
  if (!RM) {
    // the camera breathes around its pose and leans toward the pointer (less over the plan and in the passage)
    const k = (1 - pose.lib * 0.7) * (1 - Math.max(0, 1 - Math.abs(pose.pos.x - 7.3) / 4) * (pose.gate === 0 ? 0.8 : 0));
    const yaw = (Math.sin(t * 0.09) * 0.045 + idle.x * 0.09) * k;
    const dx = pose.pos.x - pose.tgt.x, dz = pose.pos.z - pose.tgt.z;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    pose.pos.x = pose.tgt.x + dx * c - dz * s; pose.pos.z = pose.tgt.z + dx * s + dz * c;
    pose.pos.y += (Math.sin(t * 0.13) * 0.12 - idle.y * 0.5) * k * (pose.lit > 0 || pose.gate === 0 ? 0.4 : 1);
  }
  syncDom(y);
  syncLib(y);
  syncTes(y);
  syncRises(y);
  const mx = Math.max(-58, Math.min(58, (pose.pos.x / A) * 52)).toFixed(1), my = Math.max(-48, Math.min(48, (pose.pos.z / B) * 43)).toFixed(1);
  if (mx !== mapX) { mapCam.setAttribute('cx', mx); mapX = mx; }
  if (my !== mapY) { mapCam.setAttribute('cy', my); mapY = my; }
  if (arena && !stoneFull) { arena.render(pose, t, hi); placeLib(); placeTags(); }
}

function start() {
  measure();
  if (RM) {
    loader.remove();
    const draw = () => { measure(); applyPose(poseAt(0)); arena?.render(pose, 0, -1); syncDom(scrollY); };
    draw();
    addEventListener('resize', () => { arena?.resize(); draw(); });
    addEventListener('scroll', () => syncDom(scrollY), { passive: true });
    domainBtns.forEach((b) => { const i = Number(b.dataset.w); const on = () => { domainBtns.forEach((o) => o.classList.toggle('is-hi', o === b)); showName(i); }; b.addEventListener('focus', on); b.addEventListener('click', on); });
    return;
  }
  gsap.ticker.add(tick);
}

async function boot() {
  const t0 = performance.now();
  const show = (p: number) => {
    const n = Math.max(1, Math.round(p * 80));
    ldNum.textContent = toRoman(n);
    ticks.forEach((l, i) => l.classList.toggle('on', i < n));
  };
  // real progress: fonts (60%), first GL frame compiled (90%), the rest is the hand-off
  const prog = { v: 0 }, shown = { v: 0 };
  const follow = () => { shown.v += (prog.v - shown.v) * 0.25; show(shown.v); };
  gsap.ticker.add(follow);
  gsap.to(prog, { v: 0.45, duration: 0.5, ease: 'power2.out' });
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1400))]);
  gsap.to(prog, { v: 0.7, duration: 0.25 });
  start();
  if (arena && !RM) { applyPose(PLAN0); arena.render(pose, 0, -1); }
  await new Promise((r) => requestAnimationFrame(() => r(0)));
  const wait = Math.max(0, 700 - (performance.now() - t0));
  await new Promise<void>((r) => gsap.to(prog, { v: 1, duration: 0.2 + wait / 1000, ease: 'power2.inOut', onComplete: () => r() }));
  gsap.ticker.remove(follow); show(1);
  if (RM) return;
  ScrollTrigger.refresh();
  measure();
  // hand-off: the plan on the loader becomes the "where you are" map in the header while the
  // camera, which starts above the building in the same plan, swings down to the hero.
  const mapSvg = $('.map svg')!.getBoundingClientRect(), ldr = ldPlan.getBoundingClientRect();
  const sc = (mapSvg.width / 120) / (ldr.width / 220);
  const dx = mapSvg.left + mapSvg.width / 2 - (ldr.left + ldr.width / 2), dy = mapSvg.top + mapSvg.height / 2 - (ldr.top + ldr.height / 2);
  loader.style.pointerEvents = 'none';
  const tl = gsap.timeline();
  tl.to('.ld__count, .ld__coord', { yPercent: -60, autoAlpha: 0, duration: 0.35, ease: 'power2.in' }, 0)
    .to(ldPlan, { x: dx, y: dy, scale: sc, duration: 0.95, ease: 'lift' }, 0.05)
    .to(loader, { backgroundColor: 'rgba(7,9,11,0)', duration: 0.6, ease: 'power2.out' }, 0.15)
    .to(intro, { v: 1, duration: 1.9, ease: 'expo.inOut' }, 0)
    .fromTo('.map', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, 0.9)
    .to(ldPlan, { autoAlpha: 0, duration: 0.2 }, 0.95)
    .fromTo('.hero__h .ln > span', { yPercent: 112 }, { yPercent: 0, duration: 1.0, ease: 'expo.out', stagger: (i: number) => lineDelay(i) }, 0.5)
    .fromTo('[data-intro]', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'expo.out' }, 0.82)
    .add(() => shine($$('.hero__h .sh')), 1.25)
    .fromTo('.hd', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, ease: 'power2.out' }, 0.7)
    .add(() => lenis?.start(), 0.8)
    .add(() => loader.remove(), 1.2); // the camera keeps settling, but the loader is gone by ~2 s
}

addEventListener('resize', () => { arena?.resize(); measure(); });
ScrollTrigger.addEventListener('refresh', measure);
document.fonts?.ready.then(() => { measure(); ScrollTrigger.refresh(); });
boot();
