// The Colosseum, drawn in light. One renderer, driven from main.ts on the gsap ticker.
// Units: 1 = 10 m. Outer wall 188 x 156 m, arena 87 x 55 m, 80 arches per tier, 4 axial gates.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export const A = 9.4, B = 7.8;       // outer wall semi-axes
export const AA = 4.35, AB = 2.75;   // arena semi-axes
const N = 80;                         // arches per ring
const TIERS = [{ y: 0, h: 1.08 }, { y: 1.18, h: 1.04 }, { y: 2.32, h: 1.0 }];
const ATTIC = { y: 3.42, h: 1.12 };
export const PIT = -2.1;              // hypogeum floor
export const WEDGES = 25;             // 14 red + 11 blue
const DW = (Math.PI * 2) / WEDGES;
const GATE_HALF = 0.36;               // half width of the axial passages (world units)
const CUT_RINGS = 10;                 // the passages run under the lower stands: rings below this are cut

export type Pose = {
  pos: THREE.Vector3; tgt: THREE.Vector3; fov: number; shift: number; lift: number;
  floor: number; cells: number; lib: number; gate: number; koth: number; glow: number;
  run: number; // seconds/1.3 since the active gate lit (light runs down its passage)
  lit: number;   // the finale: the house lights up as you walk in through Gate I
  gain?: number; // fades the active gate's light (tesserae light their gate on hover)
  sweep: number; // a slow light walking round the arcade (strongest in the hero)
  tint: THREE.Color; // the chapter's light: torch gold, lime, sunrise
  dawn: number;  // a sunrise glow on the horizon (going into the stone section)
  ember: number; // sparks rising off the sand
};

// Roman numerals as strokes in a unit box (u right, v up), so they can be carved in lines
const GLYPH: Record<string, { w: number; s: number[] }> = {
  I: { w: 0.16, s: [0, 0, 0, 1] },
  V: { w: 0.62, s: [0, 1, 0.31, 0, 0.31, 0, 0.62, 1] },
  X: { w: 0.62, s: [0, 0, 0.62, 1, 0, 1, 0.62, 0] },
  L: { w: 0.5, s: [0, 1, 0, 0, 0, 0, 0.5, 0] },
};
const romanOf = (n: number) => {
  const m: [number, string][] = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = ''; for (const [v, r] of m) while (n >= v) { s += r; n -= v; } return s;
};

const ell = (t: number, a: number, b: number, y: number) => new THREE.Vector3(a * Math.cos(t), y, b * Math.sin(t));
const ellTo = (v: THREE.Vector3, t: number, a: number, b: number, y: number) => v.set(a * Math.cos(t), y, b * Math.sin(t));

// The stands as library: red wedges hold the west half (screen left from above), blue the east.
export const wedgeAngle = (w: number) => (w < 14 ? Math.PI + (6.5 - w) * DW : (w - 14 - 5) * DW);
const wedgeOf = (t: number) => {
  const u = ((t / DW) % WEDGES + WEDGES) % WEDGES;
  const v = (u + 5.5) % WEDGES;
  if (v < 11) return 14 + Math.floor(v);
  return Math.floor((((19.5 - u) % WEDGES) + WEDGES) % WEDGES);
};
const rowAt = (f: number) => ({ a: AA + 0.45 + (A * 0.885 - AA - 0.45) * f, b: AB + 0.45 + (B * 0.865 - AB - 0.45) * f, y: 0.62 + 3.4 * Math.pow(f, 0.92) });
// angular half width of a gate passage on an ellipse ring
const slotHalf = (g: number, a: number, b: number) => GATE_HALF / (g % 2 === 0 ? b : a);
const inSlot = (t: number, a: number, b: number) => {
  for (let g = 0; g < 4; g++) {
    let d = Math.abs(t - (g * Math.PI) / 2) % (Math.PI * 2);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < slotHalf(g, a, b)) return true;
  }
  return false;
};
// arcs of a ring that skip the four passages: [t0, t1][]
const openArcs = (a: number, b: number): [number, number][] => {
  const out: [number, number][] = [];
  for (let g = 0; g < 4; g++) out.push([(g * Math.PI) / 2 + slotHalf(g, a, b), ((g + 1) * Math.PI) / 2 - slotHalf(g + 1, a, b)]);
  return out;
};

// Part of the outer ring collapsed long ago: on that side only the inner ring stands full height.
const RUIN0 = 3.62, RUIN1 = 4.48;
const ruinHeight = (t: number) => {
  if (t < RUIN0 - 0.18 || t > RUIN1 + 0.18) return 9;
  if (t > RUIN0 && t < RUIN1) return 1.1;
  const edge = t < RUIN0 ? (RUIN0 - t) / 0.18 : (t - RUIN1) / 0.18; // 0 at the break, 1 outside
  return 1.1 + edge * 4;
};

function archRing(a: number, b: number, keep: (t: number, top: number) => boolean, attic = true) {
  const v: number[] = [];
  const push = (p: THREE.Vector3, q: THREE.Vector3) => v.push(p.x, p.y, p.z, q.x, q.y, q.z);
  const span = (Math.PI * 2) / N;
  for (let i = 0; i < N; i++) {
    const c = i * span;                // gate arches sit exactly on the axes (i = 0, 20, 40, 60)
    const t0 = c - span / 2, t1 = c + span / 2;
    const u0 = t0 + span * 0.16, u1 = t1 - span * 0.16;
    for (const tier of TIERS) {
      if (!keep(c, tier.y + tier.h)) continue;
      const spring = tier.y + tier.h * 0.6, rise = tier.h * 0.28;
      push(ell(u0, a, b, tier.y), ell(u0, a, b, spring));
      push(ell(u1, a, b, tier.y), ell(u1, a, b, spring));
      let prev = ell(u0, a, b, spring);
      for (let s = 1; s <= 8; s++) {
        const k = s / 8;
        const p = ell(u0 + (u1 - u0) * k, a, b, spring + Math.sin(Math.PI * k) * rise);
        push(prev, p); prev = p;
      }
      push(ell(t0, a, b, tier.y + tier.h), ell(t1, a, b, tier.y + tier.h));
      push(ell(t0, a * 1.008, b * 1.008, tier.y + tier.h + 0.06), ell(t1, a * 1.008, b * 1.008, tier.y + tier.h + 0.06));
    }
    if (attic && keep(c, ATTIC.y + ATTIC.h)) {
      push(ell(t0, a, b, ATTIC.y + ATTIC.h), ell(t1, a, b, ATTIC.y + ATTIC.h));
      if (i % 2 === 0) {
        const w0 = c - span * 0.14, w1 = c + span * 0.14, y0 = ATTIC.y + ATTIC.h * 0.42, y1 = ATTIC.y + ATTIC.h * 0.7;
        push(ell(w0, a, b, y0), ell(w1, a, b, y0)); push(ell(w0, a, b, y1), ell(w1, a, b, y1));
        push(ell(w0, a, b, y0), ell(w0, a, b, y1)); push(ell(w1, a, b, y0), ell(w1, a, b, y1));
      }
    }
  }
  return v;
}

// The outer gate arch, three deep, on the facade
function gateArch(gi: number, a: number, b: number) {
  const v: number[] = [];
  const push = (p: THREE.Vector3, q: THREE.Vector3) => v.push(p.x, p.y, p.z, q.x, q.y, q.z);
  const span = (Math.PI * 2) / N;
  const c = gi * (Math.PI / 2);
  for (const scale of [1, 0.985, 0.97]) {
    const u0 = c - span * 0.34, u1 = c + span * 0.34, tier = TIERS[0];
    const spring = tier.y + tier.h * 0.6, rise = tier.h * 0.28;
    push(ell(u0, a * scale, b * scale, 0), ell(u0, a * scale, b * scale, spring));
    push(ell(u1, a * scale, b * scale, 0), ell(u1, a * scale, b * scale, spring));
    let prev = ell(u0, a * scale, b * scale, spring);
    for (let s = 1; s <= 10; s++) {
      const k = s / 10;
      const p = ell(u0 + (u1 - u0) * k, a * scale, b * scale, spring + Math.sin(Math.PI * k) * rise);
      push(prev, p); prev = p;
    }
  }
  return v;
}

// The axial passage from the outer gate to the arena: arched frames, floor rails and a centre line.
// aK runs 0 at the arena mouth to 1 at the outer gate, so light can run along it.
function passage(gi: number) {
  const pos: number[] = [], k: number[] = [];
  const c = (gi * Math.PI) / 2, dx = Math.round(Math.cos(c)), dz = Math.round(Math.sin(c));
  const nx = -dz, nz = dx;
  const r0 = (gi % 2 ? AB : AA) + 0.32, r1 = (gi % 2 ? B : A) * 0.975;
  const at = (s: number, side: number, y: number) => { const r = r0 + (r1 - r0) * s; return [dx * r + nx * side, y, dz * r + nz * side]; };
  const seg = (s0: number, sd0: number, y0: number, s1: number, sd1: number, y1: number) => {
    pos.push(...at(s0, sd0, y0), ...at(s1, sd1, y1)); k.push(s0, s1);
  };
  const W = GATE_HALF - 0.04, SPR = 0.66, RISE = W;
  const F = 12;
  for (let i = 0; i <= F; i++) {
    const s = i / F;
    seg(s, -W, 0, s, -W, SPR); seg(s, W, 0, s, W, SPR);
    for (let q = 0; q < 10; q++) {
      const a0 = Math.PI - (Math.PI * q) / 10, a1 = Math.PI - (Math.PI * (q + 1)) / 10;
      seg(s, Math.cos(a0) * W, SPR + Math.sin(a0) * RISE, s, Math.cos(a1) * W, SPR + Math.sin(a1) * RISE);
    }
    if (i < F) {
      const s1 = (i + 1) / F;
      seg(s, -W, 0.004, s1, -W, 0.004); seg(s, W, 0.004, s1, W, 0.004);
      seg(s, 0, 0.004, s + (s1 - s) * 0.45, 0, 0.004);
      seg(s, -W, SPR + RISE, s1, -W, SPR + RISE); // a faint keystone line along the vault
    }
  }
  // the light carries on across the sand to the hill
  for (let i = 0; i < 8; i++) {
    const s0 = -(i / 8) * 1.1, s1 = -((i + 0.45) / 8) * 1.1;
    seg(s0, 0, 0.012, s1, 0, 0.012);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1));
  return g;
}

const passVert = /* glsl */`
  attribute float aK; varying float vK; varying float vD;
  void main() { vK = aK; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const passFrag = /* glsl */`
  uniform float uOn, uRun, uTime; uniform vec3 uCol;
  varying float vK; varying float vD;
  void main() {
    float h = 1.0 - uRun * 1.25;                       // the head travels from the outer gate to the hill
    float glow = exp(-pow((vK - h) * 6.0, 2.0));
    float lit = smoothstep(h - 0.03, h + 0.12, vK);    // behind the head: already lit
    float a = uOn * (0.1 + 0.55 * lit + 1.4 * glow) + 0.05;
    a *= clamp(1.6 - vD / 30.0, 0.25, 1.0);
    gl_FragColor = vec4(uCol * (1.0 + glow * 0.6), a);
  }`;

const seatVert = /* glsl */`
  attribute float aWedge; attribute float aRow; attribute float aSeed;
  uniform float uTime, uLib, uHi, uPx, uGlow, uLit;
  varying vec3 vCol; varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float red = step(aWedge, 13.5);
    vec3 team = mix(vec3(0.078, 0.694, 0.871), vec3(1.0, 0.113, 0.095), red); // linear: the composer encodes to sRGB
    vec3 stone = vec3(0.871, 0.807, 0.674);
    float hiOn = step(-0.5, uHi);
    float hi = 1.0 - step(0.5, abs(aWedge - uHi));
    vCol = mix(stone, team, uLib);
    float flick = 0.5 + 0.5 * sin(uTime * (0.6 + aSeed * 1.4) + aSeed * 40.0);
    float a = 0.3 + 0.18 * flick * (0.4 + uLib) + 0.3 * uLib;
    a *= mix(1.0, mix(0.3, 1.0, hi), hiOn * uLib);
    // the lit wedge fills from the front row up, like a crowd standing
    float wave = 0.5 + 0.5 * sin(uTime * 3.0 - aRow * 7.0 + aSeed * 2.0);
    a += hi * hiOn * uLib * (0.55 + 0.35 * wave);
    a *= 0.75 + 0.25 * aRow;
    // the finale: the house lights up and a wave of light runs round the bowl
    float ang = atan(position.z, position.x);
    float roar = 0.5 + 0.5 * sin(ang * 2.0 - uTime * 2.2 + aRow * 1.5);
    roar *= roar;
    a += uLit * (0.22 + 0.5 * roar);
    // the house in its teams' colours, a wave of torch gold and lime running round over them
    vec3 torch = mix(vec3(1.0, 0.52, 0.16), vec3(0.467, 0.888, 0.042), step(0.5, fract(aSeed * 3.0)));
    vCol = mix(vCol, mix(team * 1.15, torch, roar * 0.8), uLit);
    float d = -mv.z;
    vA = a * clamp(1.5 - d / 52.0, 0.3, 1.0) * max(uGlow, uLit);
    gl_PointSize = uPx * (1.0 + 0.35 * uLib + hi * hiOn * uLib * (0.7 + 0.5 * wave) + uLit * 0.6 * roar) * clamp(30.0 / d, 0.6, 3.2);
  }`;
const seatFrag = /* glsl */`
  varying vec3 vCol; varying float vA;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    gl_FragColor = vec4(vCol, vA * smoothstep(0.5, 0.15, r));
  }`;

const wedgeVert = /* glsl */`
  attribute float aWedge;
  uniform float uLib, uHi, uTime;
  varying vec3 vCol; varying float vA;
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    float red = step(aWedge, 13.5);
    vCol = mix(vec3(0.078, 0.694, 0.871), vec3(1.0, 0.113, 0.095), red);
    float hi = (1.0 - step(0.5, abs(aWedge - uHi))) * step(-0.5, uHi);
    vA = uLib * (0.22 + hi * 0.86);
  }`;
const wedgeFrag = /* glsl */`
  varying vec3 vCol; varying float vA;
  void main() { gl_FragColor = vec4(vCol, vA); }`;

export const PICKS = 6;    // teams a visitor can name at once
export const PICK_H = 2.9; // a named team's cell rises from the pit floor up past the sand
const cellVert = /* glsl */`
  attribute vec4 aCell; // x, z, height, seed
  uniform float uCells, uTime;
  uniform vec4 uPick[${PICKS}];   // x, z, start time, on
  uniform vec3 uPickCol[${PICKS}];
  uniform vec3 uLime;
  varying float vA; varying float vTop; varying vec3 vCol;
  void main() {
    float dist = length(vec2(aCell.x / 4.35, aCell.y / 2.75));
    float k = clamp(uCells * 1.7 - dist * 0.7, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    float pk = 0.0; vec3 col = uLime;
    for (int i = 0; i < ${PICKS}; i++) {
      vec4 q = uPick[i];
      if (q.w > 0.5 && abs(q.x - aCell.x) + abs(q.y - aCell.y) < 0.02) {
        float u = clamp((uTime - q.z) / 1.5, 0.0, 1.0);
        pk = u * u * u * (u * (u * 6.0 - 15.0) + 10.0); // heavy start, runs, settles on its stop
        col = uPickCol[i];
      }
    }
    vec3 p = position;
    float h = mix(aCell.z * k, ${PICK_H.toFixed(2)}, pk);
    p.y = ${PIT.toFixed(2)} + p.y * max(h, 0.001);
    float wdt = 0.42 + 0.06 * pk;
    p.x = p.x * wdt + aCell.x;
    p.z = p.z * wdt + aCell.y;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float pulse = 0.55 + 0.45 * sin(uTime * 1.7 + aCell.w * 50.0);
    vTop = position.y;
    vCol = col;
    float base = k * (0.35 + 0.65 * pulse * step(0.72, fract(aCell.w * 7.0)));
    vA = max(base, pk) * clamp(1.4 - (-mv.z) / 40.0, 0.25, 1.0);
  }`;
const cellFrag = /* glsl */`
  varying float vA; varying float vTop; varying vec3 vCol;
  void main() { gl_FragColor = vec4(vCol, vA * (0.55 + 0.45 * vTop)); }`;

export function createArena(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const night = new THREE.Color('#07090b');
  renderer.setClearColor(night, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(night, 0.026);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
  // Bloom, so the lime, the team colours and the torchlight actually glow. The scene is light on
  // black, so a luminance threshold already selects the lit parts; the blur chain starts at a
  // quarter of the drawing buffer, which keeps it cheap. MSAA on the composer target keeps the
  // lines as clean as the canvas's own antialiasing.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.9, 0.55, 0.42);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const stone = new THREE.Color('#efe9dc');
  const lime = new THREE.Color('#b6f23a');

  const wallMat = new THREE.LineBasicMaterial({ color: stone, transparent: true, opacity: 0.5, fog: true, depthWrite: false });
  // A slow light walks round the arcade, like the sun moving over the travertine: the hero's idle life
  // The light carries the chapter's colour (torch gold at the wall, lime under the floor, sunrise
  // going into the stone) and a thin specular glint races along the arch lines now and then.
  const sweepU = { uSweep: { value: 0 }, uSweepOn: { value: 0 }, uGlint: { value: 0 }, uTint: { value: new THREE.Color('#ffb25e') } };
  const addSweep = (m: THREE.LineBasicMaterial) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, sweepU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vAng;\nvarying float vHy;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAng = atan(position.z, position.x);\nvHy = position.y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSweep;\nuniform float uSweepOn;\nuniform float uGlint;\nuniform vec3 uTint;\nvarying float vAng;\nvarying float vHy;')
        .replace('#include <opaque_fragment>', [
          'float sd = abs(mod(vAng - uSweep + 3.14159265, 6.2831853) - 3.14159265);',
          'float sw = exp(-sd * sd * 22.0) * uSweepOn * (0.55 + 0.45 * smoothstep(0.0, 4.5, vHy));',
          'float gd = abs(mod(vAng - uGlint + 3.14159265, 6.2831853) - 3.14159265);',
          'float gl = exp(-gd * gd * 2600.0) * (0.35 + 0.65 * uSweepOn);',
          'outgoingLight = mix(outgoingLight, uTint * 1.25, sw * 0.7) + vec3(1.0, 0.97, 0.9) * gl * 1.6;',
          'diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + sw * 2.0 + gl * 4.0));',
          '#include <opaque_fragment>',
        ].join('\n'));
    };
    m.customProgramCacheKey = () => 'colosseum-sweep';
  };
  addSweep(wallMat);
  const lines = (v: number[], m: THREE.Material) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return new THREE.LineSegments(g, m);
  };
  scene.add(lines(archRing(A, B, (t, top) => top <= ruinHeight(t)), wallMat));
  scene.add(lines(archRing(A * 0.992, B * 0.992, (t, top) => top <= ruinHeight(t)), wallMat));
  // The entrance numbers carved over the ground-floor arches, I to LXXVI. The four axial gates
  // were never numbered, just as on the real building.
  {
    const v: number[] = [], span = (Math.PI * 2) / N, H = 0.07, Y0 = 0.975, R = 1.004;
    let n = 0;
    for (let i = 0; i < N; i++) {
      if (i % 20 === 0) continue;
      n++;
      const c = i * span;
      if (ruinHeight(c) < 1.08) continue;
      const word = romanOf(n);
      const gap = 0.2;
      let width = 0; for (const ch of word) width += GLYPH[ch].w + gap; width -= gap;
      const ds = Math.sqrt((A * Math.sin(c)) ** 2 + (B * Math.cos(c)) ** 2); // arc length per radian here
      let u = -width / 2;
      for (const ch of word) {
        const g = GLYPH[ch];
        for (let k = 0; k < g.s.length; k += 2) {
          const t = c - ((u + g.s[k]) * H) / ds, y = Y0 + g.s[k + 1] * H; // reads left to right from outside
          const p = ell(t, A * R, B * R, y);
          v.push(p.x, p.y, p.z);
        }
        u += g.w + gap;
      }
    }
    scene.add(lines(v, wallMat));
  }
  const innerMat = wallMat.clone(); innerMat.opacity = 0.32; addSweep(innerMat);
  scene.add(lines(archRing(A * 0.9, B * 0.88, (t) => t > RUIN0 - 0.25 && t < RUIN1 + 0.25), innerMat));

  // Hidden-line occluders: the building is solid night stone, so lines behind it disappear
  const occ = new THREE.MeshBasicMaterial({ color: night, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  const strip = (pts: (t: number) => [THREE.Vector3, THREE.Vector3], t0: number, t1: number, seg: number) => {
    const v: number[] = [], idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const [lo, hi] = pts(t0 + ((t1 - t0) * i) / seg);
      v.push(lo.x, lo.y, lo.z, hi.x, hi.y, hi.z);
      if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, occ); m.renderOrder = -1;
    return m;
  };
  const tops = [...TIERS.map((t) => t.y + t.h), ATTIC.y + ATTIC.h];
  const keptTop = (t: number) => { const r = ruinHeight(t); let top = 0; for (const h of tops) if (h <= r) top = h; return top; };
  scene.add(strip((t) => [ell(t, A * 0.996, B * 0.996, 0), ell(t, A * 0.996, B * 0.996, keptTop(t))], 0, Math.PI * 2, 640));
  scene.add(strip((t) => [ell(t, A * 0.897, B * 0.877, 0), ell(t, A * 0.897, B * 0.877, TIERS[2].y + TIERS[2].h)], RUIN0 - 0.25, RUIN1 + 0.25, 80));
  // the stands as a stepped bowl, from the podium up to the wall; the four passages cut the lower rows
  {
    const ROWS = 26;
    const rings: { a: number; b: number; y: number }[] = [{ a: AA + 0.32, b: AB + 0.32, y: 0 }, { a: AA + 0.32, b: AB + 0.32, y: 0.5 }];
    for (let r = 0; r < ROWS; r++) rings.push(rowAt(r / (ROWS - 1)));
    rings.push({ a: A * 0.996, b: B * 0.996, y: rings[rings.length - 1].y });
    for (let r = 0; r < rings.length - 1; r++) {
      const p = rings[r], q = rings[r + 1];
      const fn = (t: number): [THREE.Vector3, THREE.Vector3] => [ell(t, p.a, p.b, p.y - 0.02), ell(t, q.a, q.b, q.y - 0.02)];
      if (r < CUT_RINGS) for (const [t0, t1] of openArcs((p.a + q.a) / 2, (p.b + q.b) / 2)) scene.add(strip(fn, t0, t1, 40));
      else scene.add(strip(fn, 0, Math.PI * 2, 160));
    }
    // the vault over each passage, so the cut reads as a tunnel under the upper stands
    const cut = rowAt((CUT_RINGS - 2) / (ROWS - 1));
    for (let g = 0; g < 4; g++) {
      const c = (g * Math.PI) / 2, dx = Math.round(Math.cos(c)), dz = Math.round(Math.sin(c));
      const r0 = (g % 2 ? AB : AA) + 0.32, r1 = g % 2 ? cut.b : cut.a;
      const v: number[] = [], idx: number[] = [];
      const W = GATE_HALF + 0.02, H = cut.y;
      // a face across the mouth above the arch, from the podium up to the cut row
      [[r0, -W, 0.66 + GATE_HALF], [r0, W, 0.66 + GATE_HALF], [r0, -W, H], [r0, W, H], [r1, -W, H], [r1, W, H]].forEach(([r, s, y]) => v.push(dx * r - dz * s, y, dz * r + dx * s));
      idx.push(0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, occ); m.renderOrder = -1; scene.add(m);
    }
  }

  // Ground rings around the building and the arena outline
  const ringMat = new THREE.LineBasicMaterial({ color: stone, transparent: true, opacity: 0.14, fog: true, depthWrite: false });
  const ring = (a: number, b: number, y: number, seg = 220, skip = false) => {
    const v: number[] = [];
    for (let i = 0; i < seg; i++) {
      const t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
      if (skip && (inSlot(t0, a, b) || inSlot(t1, a, b))) continue;
      const p = ell(t0, a, b, y), q = ell(t1, a, b, y);
      v.push(p.x, p.y, p.z, q.x, q.y, q.z);
    }
    return v;
  };
  scene.add(lines([...ring(A * 1.2, B * 1.24, 0), ...ring(A * 1.55, B * 1.62, 0), ...ring(A * 2.2, B * 2.3, 0)], ringMat));
  const arenaMat = new THREE.LineBasicMaterial({ color: lime, transparent: true, opacity: 0.7, fog: true, depthWrite: false });
  scene.add(lines([...ring(AA, AB, 0.02, 220, true), ...ring(AA + 0.32, AB + 0.32, 0.5, 220, true)], arenaMat));

  // Gates: the facade arch plus a passage of arched frames that light runs down into the arena
  const gateMats = [0, 1, 2, 3].map(() => new THREE.LineBasicMaterial({ color: lime, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  gateMats.forEach((m, i) => scene.add(lines(gateArch(i, A, B), m)));
  const passMats = [0, 1, 2, 3].map(() => new THREE.ShaderMaterial({
    vertexShader: passVert, fragmentShader: passFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uOn: { value: 0 }, uRun: { value: 1 }, uTime: { value: 0 }, uCol: { value: lime } },
  }));
  passMats.forEach((m, i) => scene.add(new THREE.LineSegments(passage(i), m)));
  // when the light reaches the sand it floods the arena floor
  const floodMat = new THREE.LineBasicMaterial({ color: lime, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const flood = new THREE.Group();
  for (let i = 0; i < 3; i++) { const l = lines(ring(AA, AB, 0.03 + i * 0.002, 160), floodMat); l.scale.setScalar(1 - i * 0.06); flood.add(l); }
  scene.add(flood);

  // The stands: rows of seats as points, split into 25 wedges (red west, blue east)
  const seatMat = new THREE.ShaderMaterial({
    vertexShader: seatVert, fragmentShader: seatFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uLib: { value: 0 }, uHi: { value: -1 }, uPx: { value: 2 }, uGlow: { value: 1 }, uLit: { value: 0 } },
  });
  {
    const pos: number[] = [], wedge: number[] = [], row: number[] = [], seed: number[] = [];
    const ROWS = 26;
    for (let r = 0; r < ROWS; r++) {
      const f = r / (ROWS - 1);
      const { a, b, y } = rowAt(f);
      const per = Math.PI * Math.sqrt(2 * (a * a + b * b));
      const n = Math.round(per / 0.105);
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const u = t / DW;
        const frac = (u + 0.5) % 1;           // the stairs between wedges
        if (frac < 0.04 || frac > 0.96) continue;
        if (r < CUT_RINGS - 2 && inSlot(t, a, b)) continue;
        const p = ell(t, a, b, y);
        pos.push(p.x, p.y, p.z); wedge.push(wedgeOf(t)); row.push(f); seed.push(Math.random());
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aWedge', new THREE.Float32BufferAttribute(wedge, 1));
    g.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 1));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    scene.add(new THREE.Points(g, seatMat));
  }

  // Wedge outlines: faint in plan, the active one drawn bright in its team colour
  const wedgeMat = new THREE.ShaderMaterial({
    vertexShader: wedgeVert, fragmentShader: wedgeFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uLib: { value: 0 }, uHi: { value: -1 }, uTime: { value: 0 } },
  });
  {
    const pos: number[] = [], wid: number[] = [];
    const add = (p: THREE.Vector3, q: THREE.Vector3, w: number) => { pos.push(p.x, p.y + 0.03, p.z, q.x, q.y + 0.03, q.z); wid.push(w, w); };
    const F = [0, 0.2, 0.4, 0.6, 0.8, 1];
    for (let w = 0; w < WEDGES; w++) {
      const tc = wedgeAngle(w), t0 = tc - DW * 0.46, t1 = tc + DW * 0.46;
      for (const f of [0, 1]) {
        const r = rowAt(f);
        for (let s = 0; s < 10; s++) add(ell(t0 + ((t1 - t0) * s) / 10, r.a, r.b, r.y), ell(t0 + ((t1 - t0) * (s + 1)) / 10, r.a, r.b, r.y), w);
      }
      for (const t of [t0, t1]) for (let i = 0; i < F.length - 1; i++) {
        const p = rowAt(F[i]), q = rowAt(F[i + 1]);
        add(ell(t, p.a, p.b, p.y), ell(t, q.a, q.b, q.y), w);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aWedge', new THREE.Float32BufferAttribute(wid, 1));
    scene.add(new THREE.LineSegments(g, wedgeMat));
  }

  // Arena floor: an opaque deck that fades away to reveal the hypogeum
  const floorMat = new THREE.MeshBasicMaterial({ color: night, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide });
  const floorGeo = new THREE.CircleGeometry(1, 96); floorGeo.rotateX(-Math.PI / 2); floorGeo.scale(AA, 1, AB);
  // drawn first and writing depth, so the pit stays hidden and the light on the sand stays on top
  const floor = new THREE.Mesh(floorGeo, floorMat); floor.position.y = 0.0; floor.renderOrder = -1;
  scene.add(floor);

  // Hypogeum: corridors along the long axis on the pit floor
  const pitMat = new THREE.LineBasicMaterial({ color: stone, transparent: true, opacity: 0, fog: true, depthWrite: false });
  {
    const v: number[] = [];
    for (let z = -2.4; z <= 2.41; z += 0.6) {
      const half = AA * Math.sqrt(Math.max(0, 1 - (z / AB) ** 2));
      v.push(-half, PIT, z, half, PIT, z);
    }
    for (let x = -4; x <= 4.01; x += 0.6) {
      const half = AB * Math.sqrt(Math.max(0, 1 - (x / AA) ** 2));
      v.push(x, PIT, -half, x, PIT, half);
    }
    v.push(...ring(AA, AB, PIT));
    for (let i = 0; i < 24; i++) { const p = ell((i / 24) * Math.PI * 2, AA, AB, PIT); v.push(p.x, PIT, p.z, p.x, 0, p.z); }
    scene.add(lines(v, pitMat));
  }

  // Team cells: boxes that rise like the old lifts, one per isolated team instance
  const cellMat = new THREE.ShaderMaterial({
    vertexShader: cellVert, fragmentShader: cellFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uCells: { value: 0 }, uTime: { value: 0 }, uLime: { value: lime },
      uPick: { value: Array.from({ length: PICKS }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uPickCol: { value: Array.from({ length: PICKS }, () => new THREE.Color()) },
    },
  });
  const cellXZ: [number, number][] = [];
  {
    const box = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    box.translate(0, 0.5, 0);
    const base = box.getAttribute('position').array as Float32Array;
    const pos: number[] = [], cell: number[] = [];
    for (let x = -3.9; x <= 3.91; x += 0.6) for (let z = -2.4; z <= 2.41; z += 0.6) {
      const cx = x + 0.3, cz = z + 0.3;
      if ((cx / (AA - 0.3)) ** 2 + (cz / (AB - 0.3)) ** 2 > 1) continue;
      const h = 0.7 + Math.random() * 1.5, s = Math.random();
      cellXZ.push([cx, cz]);
      for (let i = 0; i < base.length; i += 3) { pos.push(base[i], base[i + 1], base[i + 2]); cell.push(cx, cz, h, s); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 4));
    const m = new THREE.LineSegments(g, cellMat); m.frustumCulled = false;
    scene.add(m);
  }

  // Dominion: four teams contest the hill at the centre. One holds it, the others push in.
  const TEAMS = 4, SQUAD = 9, TRAIL = 5;
  const teamCols = ['#ff5f57', '#4fd8f0', '#b6f23a', '#efe9dc'].map((c) => new THREE.Color(c));
  const kothGeo = new THREE.BufferGeometry();
  kothGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(TEAMS * SQUAD * TRAIL * 3), 3));
  const kothCols: number[] = [];
  for (let i = 0; i < TEAMS; i++) for (let s = 0; s < SQUAD; s++) for (let k = 0; k < TRAIL; k++) { const c = teamCols[i]; const f = Math.pow(1 - k / TRAIL, 1.6); kothCols.push(c.r * f, c.g * f, c.b * f); }
  kothGeo.setAttribute('color', new THREE.Float32BufferAttribute(kothCols, 3));
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d')!; const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, '#fff'); r.addColorStop(0.45, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  })();
  const kothMat = new THREE.PointsMaterial({ size: 0.16, map: dotTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const kothPts = new THREE.Points(kothGeo, kothMat); kothPts.frustumCulled = false;
  scene.add(kothPts);
  const hillMat = new THREE.LineBasicMaterial({ color: lime, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  // the hill: stepped rings, a mast and a pennant
  scene.add(lines([...ring(0.62, 0.48, 0.04, 64), ...ring(0.42, 0.33, 0.18, 56), ...ring(0.24, 0.19, 0.32, 48), 0, 0.32, 0, 0, 1.75, 0, 0, 1.75, 0, 0.42, 1.6, 0, 0.42, 1.6, 0, 0, 1.45, 0], hillMat));
  const captureMat = new THREE.LineBasicMaterial({ color: lime, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const capture = lines(ring(0.62, 0.48, 0.05, 64), captureMat);
  scene.add(capture);
  const pennant = new THREE.Color();

  // Soft round sprite for every glowing point
  const softDot = /* glsl */`
    float softDot() { vec2 c = gl_PointCoord - 0.5; float r = length(c); if (r > 0.5) discard; return smoothstep(0.5, 0.0, r); }`;

  // Embers: sparks lift off the sand (or off the cells when the floor is open) in the chapter's
  // colour. All motion lives in the vertex shader, so the CPU does nothing per frame.
  const EMBERS = 260;
  const emberMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uCol: { value: new THREE.Color('#ffb25e') }, uBase: { value: 0 }, uPx: { value: 2 } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; // x, z, speed, phase
      uniform float uTime, uOn, uBase, uPx;
      varying float vA;
      void main() {
        float life = fract(aSeed.w + uTime * aSeed.z);
        vec3 p = vec3(aSeed.x, uBase + life * (3.2 + aSeed.z * 20.0), aSeed.y);
        p.x += sin(uTime * 0.9 + aSeed.w * 31.0) * 0.35 * life;
        p.z += cos(uTime * 0.7 + aSeed.w * 17.0) * 0.35 * life;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float flick = 0.6 + 0.4 * sin(uTime * 13.0 + aSeed.w * 90.0);
        vA = uOn * sin(life * 3.14159) * flick;
        gl_PointSize = uPx * (1.2 + 1.4 * (1.0 - life)) * clamp(24.0 / -mv.z, 0.5, 4.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; varying float vA;
      ${softDot}
      void main() { float d = softDot(); gl_FragColor = vec4(uCol * (1.0 + d), vA * d); }`,
  });
  {
    const seed = new Float32Array(EMBERS * 4);
    for (let i = 0; i < EMBERS; i++) {
      const t = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.95;
      seed.set([Math.cos(t) * AA * r, Math.sin(t) * AB * r, 0.035 + Math.random() * 0.07, Math.random()], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EMBERS * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const pts = new THREE.Points(g, emberMat); pts.frustumCulled = false; scene.add(pts);
  }

  // Riders: motes of light that ride each gate passage in from the outer arch to the sand
  const RIDE = 18;
  const riderMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOn: { value: [0, 0, 0, 0] }, uCol: { value: lime }, uPx: { value: 2 } },
    vertexShader: /* glsl */`
      attribute vec3 aRide; // gate, phase, lane
      uniform float uTime, uPx; uniform float uOn[4];
      varying float vA;
      void main() {
        int g = int(aRide.x + 0.5);
        float on = g == 0 ? uOn[0] : g == 1 ? uOn[1] : g == 2 ? uOn[2] : uOn[3];
        float ang = aRide.x * 1.5707963;
        vec2 dir = vec2(floor(cos(ang) + 0.5), floor(sin(ang) + 0.5));
        vec2 nrm = vec2(-dir.y, dir.x);
        bool odd = mod(aRide.x, 2.0) > 0.5;
        float r0 = (odd ? ${AB.toFixed(2)} : ${AA.toFixed(2)}) - 1.4;
        float r1 = (odd ? ${B.toFixed(2)} : ${A.toFixed(2)}) * 0.99;
        float k = fract(aRide.y + uTime * 0.16);
        float r = mix(r1, r0, k);
        vec3 p = vec3(dir.x * r + nrm.x * aRide.z * 0.26, 0.12 + 0.55 * fract(aRide.y * 7.3) + 0.05 * sin(uTime * 3.0 + aRide.y * 40.0), dir.y * r + nrm.y * aRide.z * 0.26);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vA = on * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.75, 1.0, k));
        gl_PointSize = uPx * 1.8 * clamp(14.0 / -mv.z, 0.6, 5.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; varying float vA;
      ${softDot}
      void main() { float d = softDot(); gl_FragColor = vec4(uCol * (1.0 + 1.5 * d), vA * d); }`,
  });
  {
    const a = new Float32Array(4 * RIDE * 3);
    for (let g = 0; g < 4; g++) for (let i = 0; i < RIDE; i++) a.set([g, i / RIDE + Math.random() * 0.03, Math.random() * 2 - 1], (g * RIDE + i) * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * RIDE * 3), 3));
    geo.setAttribute('aRide', new THREE.BufferAttribute(a, 3));
    const pts = new THREE.Points(geo, riderMat); pts.frustumCulled = false; scene.add(pts);
  }

  // Light shafts: daylight falling through each gate and spreading across the sand
  const shaftMats = [0, 1, 2, 3].map(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOn: { value: 0 }, uCol: { value: new THREE.Color('#fff1c9') }, uTime: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uOn, uTime; uniform vec3 uCol; varying vec2 vUv;
      void main() {
        float along = vUv.x;  // 0 at the outer arch, 1 out on the sand
        float edge = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float rays = 0.75 + 0.25 * sin(vUv.y * 23.0 + uTime * 0.4) * sin(vUv.y * 9.0 - uTime * 0.25);
        float a = uOn * pow(edge, 1.6) * smoothstep(0.0, 0.08, along) * pow(1.0 - along, 1.3) * rays * 0.3;
        gl_FragColor = vec4(uCol, a);
      }`,
  }));
  shaftMats.forEach((m, gi) => {
    const c = (gi * Math.PI) / 2, dx = Math.round(Math.cos(c)), dz = Math.round(Math.sin(c));
    const nx = -dz, nz = dx;
    const r1 = (gi % 2 ? B : A) * 1.02, r0 = (gi % 2 ? AB : AA) - 2.2;
    const v: number[] = [], uv: number[] = [], idx: number[] = [];
    // two crossed ribbons: one standing, one lying on the floor of the passage
    const ribbon = (w0: number, w1: number, h0: number, h1: number, flat: boolean) => {
      const base = v.length / 3;
      const S = 12;
      for (let i = 0; i <= S; i++) {
        const s = i / S, r = r1 + (r0 - r1) * s, w = w0 + (w1 - w0) * s, h = h0 + (h1 - h0) * s;
        if (flat) { v.push(dx * r - nx * w, 0.02, dz * r - nz * w, dx * r + nx * w, 0.02, dz * r + nz * w); }
        else { v.push(dx * r, 0.02, dz * r, dx * r, h, dz * r); }
        uv.push(s, 0, s, 1);
        if (i < S) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    };
    ribbon(0, 0, 0.95, 1.9, false);
    ribbon(0.3, 1.5, 0, 0, true);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    scene.add(new THREE.Mesh(geo, m));
  });

  // The light head as a flare: a soft star where the run is, so bloom catches it
  const flareTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(230,255,170,0.85)'); r.addColorStop(0.4, 'rgba(182,242,58,0.18)'); r.addColorStop(1, 'rgba(182,242,58,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'lighter';
    const streak = g.createLinearGradient(0, 64, 128, 64);
    streak.addColorStop(0, 'rgba(255,255,255,0)'); streak.addColorStop(0.5, 'rgba(255,255,240,0.7)'); streak.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = streak; g.fillRect(0, 62, 128, 4);
    return new THREE.CanvasTexture(c);
  })();
  const flareMat = new THREE.SpriteMaterial({ map: flareTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const flare = new THREE.Sprite(flareMat); flare.scale.setScalar(1.2); scene.add(flare);

  // A horizon glow behind everything: sunrise going into the stone, a warm wash at the finale
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uDawn: { value: 0 }, uCol: { value: new THREE.Color('#ff9b62') } },
    vertexShader: /* glsl */`varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uDawn; uniform vec3 uCol; varying vec3 vP;
      void main() {
        vec3 d = normalize(vP);
        float h = d.y + 0.02;
        // a thin hot band on the horizon, light carried a little way up, and none below the ground line
        float band = h > 0.0 ? exp(-h * 16.0) : exp(h * 60.0);
        float haze = (h > 0.0 ? exp(-h * 4.0) : exp(h * 60.0)) * 0.35;
        vec3 night = vec3(0.0021, 0.0027, 0.0033); // #07090b in linear
        vec3 col = uCol * uCol * 1.6;           // more saturated than the tint itself
        gl_FragColor = vec4(night + (col * band + uCol * haze * 0.25) * uDawn * 0.6 + vec3(0.012, 0.008, 0.035) * (h > 0.0 ? exp(-h * 3.0) : exp(h * 60.0)) * uDawn, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), skyMat); sky.renderOrder = -3; scene.add(sky);

  // Dust in the night air
  const DUST = 700;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 30; dustPos[i * 3 + 1] = Math.random() * 9; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 26; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: stone, size: 0.035, transparent: true, opacity: 0.35, depthWrite: false, fog: true });
  scene.add(new THREE.Points(dustGeo, dustMat));

  let w = 1, h = 1;
  const resize = () => {
    w = canvas.clientWidth || innerWidth; h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, w < 700 ? 1.5 : 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const pr = renderer.getPixelRatio();
    composer.setPixelRatio(pr); composer.setSize(w, h);
    bloom.setSize(Math.round((w * pr) / 2), Math.round((h * pr) / 2)); // blur from a quarter-size buffer
    seatMat.uniforms.uPx.value = (w < 700 ? 2.2 : 2.6) * pr;
    emberMat.uniforms.uPx.value = riderMat.uniforms.uPx.value = pr;
  };
  resize();

  const kp = kothGeo.getAttribute('position') as THREE.BufferAttribute;
  const v3 = new THREE.Vector3();
  let lastOwner = -1, capT = -9;
  function render(p: Pose, t: number, hi: number) {
    camera.position.copy(p.pos);
    camera.lookAt(p.tgt);
    // portrait screens keep the building's width in frame
    const asp = w / h;
    camera.fov = asp < 1 ? Math.min(76, p.fov * Math.pow(1.25 / asp, 0.62)) : p.fov;
    camera.setViewOffset(w, h, -p.shift * w, p.lift * h, w, h);
    camera.updateProjectionMatrix();

    seatMat.uniforms.uTime.value = t;
    seatMat.uniforms.uLib.value = p.lib;
    seatMat.uniforms.uHi.value = hi;
    seatMat.uniforms.uGlow.value = p.glow;
    seatMat.uniforms.uLit.value = p.lit;
    sweepU.uSweep.value = -0.95 + Math.sin(t * 0.19) * 1.3 + t * 0.05; // passes the hero view, turns back, slowly walks on
    sweepU.uSweepOn.value = p.sweep;
    sweepU.uGlint.value = -t * 0.62; // a glint races round the arcade every ten seconds
    sweepU.uTint.value.copy(p.tint);
    emberMat.uniforms.uTime.value = t; emberMat.uniforms.uOn.value = p.ember;
    emberMat.uniforms.uCol.value.copy(p.tint); emberMat.uniforms.uBase.value = PIT * p.floor;
    skyMat.uniforms.uDawn.value = p.dawn; skyMat.uniforms.uCol.value.copy(p.tint);
    bloom.strength = 0.85 + 0.35 * p.lit + 0.25 * p.lib;
    wedgeMat.uniforms.uLib.value = p.lib; wedgeMat.uniforms.uHi.value = hi; wedgeMat.uniforms.uTime.value = t;
    wallMat.opacity = (0.5 - 0.2 * p.lib) * p.glow + 0.25 * p.lit; innerMat.opacity = 0.32 * p.glow + 0.2 * p.lit;
    floorMat.opacity = 1 - p.floor; floorMat.depthWrite = p.floor < 0.02;
    floor.visible = p.floor < 0.995;
    pitMat.opacity = 0.32 * p.floor;
    cellMat.uniforms.uCells.value = p.cells;
    cellMat.uniforms.uTime.value = t;
    const active = Math.round(p.gate);
    // at the finale every gate opens: all four passages, their riders and shafts light up
    gateMats.forEach((m, i) => { m.opacity = Math.max(Math.max(0, 1 - Math.abs(p.gate - i) * 1.6) * (p.gain ?? 1), p.lit) * 0.95 + 0.1 * p.glow; });
    const rideOn = riderMat.uniforms.uOn.value as number[];
    passMats.forEach((m, i) => {
      const on = Math.max(Math.max(0, 1 - Math.abs(p.gate - i) * 1.6) * (p.gain ?? 1), p.lit * 0.85);
      m.uniforms.uOn.value = on;
      m.uniforms.uRun.value = i === active ? Math.min(1, p.run) : 1;
      m.uniforms.uTime.value = t;
      // riders follow the light once it has run; shafts fall through the open gate
      const ran = i === active ? Math.min(1, Math.max(0, p.run * 1.4 - 0.2)) : 1;
      rideOn[i] = on * ran * (1 - p.lib);
      shaftMats[i].uniforms.uOn.value = on * ran * (0.55 + 0.45 * p.sweep);
      shaftMats[i].uniforms.uTime.value = t;
    });
    riderMat.uniforms.uTime.value = t;
    // the head of the running light flares as it travels down the passage
    if (active >= 0 && active < 4 && p.run < 1 && onA0(p, active) > 0.3) {
      const c = (active * Math.PI) / 2, dx = Math.round(Math.cos(c)), dz = Math.round(Math.sin(c));
      const r0 = (active % 2 ? AB : AA) + 0.32, r1 = (active % 2 ? B : A) * 0.975;
      const k = 1 - p.run * 1.25;
      const r = r0 + (r1 - r0) * Math.max(-0.25, k);
      flare.position.set(dx * r, 0.55, dz * r);
      flareMat.opacity = Math.sin(Math.min(1, p.run) * Math.PI) * onA0(p, active);
      flare.visible = true;
    } else flare.visible = false;
    const arr = Math.min(1, Math.max(0, (p.run - 0.78) / 0.9));
    const onA = active >= 0 && active < 4 ? Math.max(0, 1 - Math.abs(p.gate - active) * 1.6) * (p.gain ?? 1) : 0;
    if (p.lit > 0.002) {
      // walking in at the finale: one ring of light floods the sand as the house comes up
      const l = Math.min(1, p.lit * 1.25);
      flood.scale.setScalar(0.08 + 0.92 * (1 - Math.pow(1 - l, 3)));
      floodMat.opacity = (1 - l) * 0.9;
      arenaMat.opacity = 0.7 + 0.3 * p.lit;
    } else {
      flood.scale.setScalar(0.08 + 0.92 * (1 - Math.pow(1 - arr, 3)));
      floodMat.opacity = arr > 0 && arr < 1 ? (1 - arr) * 0.9 * onA : 0;
      arenaMat.opacity = 0.7 + (arr > 0 && arr < 1 ? (1 - arr) * 0.3 * onA : 0);
    }

    kothMat.opacity = Math.pow(p.koth, 3); hillMat.opacity = Math.pow(p.koth, 2) * 0.9;
    kothPts.visible = p.koth > 0.01;
    if (p.koth > 0.01) {
      const PER = 2.8;
      const owner = Math.floor(t / PER) % TEAMS, ph = (t % PER) / PER;
      if (owner !== lastOwner) { lastOwner = owner; capT = t; }
      pennant.copy(teamCols[owner]);
      hillMat.color.lerp(pennant, 0.12);
      const ca = Math.min(1, (t - capT) / 0.9);
      capture.scale.setScalar(1 + ca * 2.6);
      captureMat.color.copy(pennant); captureMat.opacity = p.koth * (1 - ca) * 0.9;
      for (let i = 0; i < TEAMS; i++) {
        const holds = i === owner, next = i === (owner + 1) % TEAMS;
        for (let s = 0; s < SQUAD; s++) {
          for (let k = 0; k < TRAIL; k++) {
            const tt = t - k * 0.045;
            const home = (i / TEAMS) * Math.PI * 2 + 0.6;
            const jitter = Math.sin(tt * 1.7 + s * 2.3 + i) * 0.22;
            let ang: number, r: number;
            if (holds) { ang = tt * 0.9 + (s / SQUAD) * Math.PI * 2; r = 0.62 + 0.08 * Math.sin(tt * 3 + s); }
            else {
              // the challengers mass at their gate side, the next one charges as the hold runs out
              const push = next ? Math.pow(ph, 2.2) : 0.25 + 0.15 * Math.sin(tt * 0.8 + i * 2.1);
              ang = home + (s / SQUAD - 0.5) * 0.7 + jitter * 0.5 + Math.sin(tt * 0.4 + i) * 0.25;
              r = 3.1 - push * 2.25 + Math.sin(tt * 2.1 + s * 1.3) * 0.12;
            }
            kp.setXYZ((i * SQUAD + s) * TRAIL + k, Math.cos(ang) * r * (AA / AB) * 0.62, 0.1, Math.sin(ang) * r * 0.62);
          }
        }
      }
      kp.needsUpdate = true;
    }
    for (let i = 0; i < DUST; i++) { let y = dustPos[i * 3 + 1] + 0.0025; if (y > 9) y = 0; dustPos[i * 3 + 1] = y; }
    (dustGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    composer.render();
  }
  const onA0 = (p: Pose, i: number) => Math.max(0, 1 - Math.abs(p.gate - i) * 1.6) * (p.gain ?? 1);

  // screen position (css px) of a point, for DOM labels tied to the scene
  const toScreen = (v: THREE.Vector3) => { v.project(camera); return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, z: v.z }; };
  const r62 = rowAt(0.62);
  const wedgePoint = (i: number) => toScreen(ellTo(v3, wedgeAngle(i), r62.a, r62.b, r62.y));
  // Named teams: which cells they take, in an order that spreads them across the pit
  const AIM: [number, number][] = [[-0.9, -0.3], [0.9, 0.9], [-2.4, 0.9], [0.6, -1.5], [-2.1, -1.5], [2.1, -0.3]];
  const order = AIM.map(([ax, az]) => {
    let best = 0, bd = 1e9;
    cellXZ.forEach(([x, z], i) => { const d = (x - ax) ** 2 + (z - az) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  });
  const picks = cellMat.uniforms.uPick.value as THREE.Vector4[];
  const pickCols = cellMat.uniforms.uPickCol.value as THREE.Color[];
  const pick = (slot: number, t: number, color: string) => {
    const s = slot % PICKS, [x, z] = cellXZ[order[s]];
    picks[s].set(x, z, t, 1); pickCols[s].set(color);
  };
  // screen position (css px) of a named team's cell top; z > 1 means behind the camera
  const pickPoint = (slot: number) => { const q = picks[slot]; return toScreen(v3.set(q.x, PIT + PICK_H + 0.1, q.y)); };
  const arenaBox = () => {
    const c = toScreen(v3.set(0, 0.02, 0));
    const e = toScreen(v3.set(AA, 0.02, 0));
    return { x: c.x, y: c.y, rx: Math.abs(e.x - c.x) };
  };

  return { render, resize, renderer, wedgePoint, arenaBox, pick, pickPoint };
}
