// Colosseum (/colosseum/, src/colosseum/main.ts + scene.ts): its loader counts the 80 arches in
// plan, then the camera swings down from straight overhead into the night view of the line-drawn
// building while the headline rises line by line and the side copy fades up. The card runs the
// page's own scene: at rest it holds the finished hero frame; playing replays the swing, then the
// camera breathes and leans toward the pointer like the page's idle camera.
import * as THREE from 'three';
import { gsap } from 'gsap';
import type { Hero } from './heroes';
import { createArena, type Pose } from '../colosseum/scene';

type Cam = { p: [number, number, number]; t: [number, number, number]; fov: number; shift: number; sweep: number; ember: number; dawn: number };
const sph = (az: number, el: number, d: number, ty: number): [number, number, number] => [d * Math.cos(el) * Math.cos(az), ty + d * Math.sin(el), d * Math.cos(el) * Math.sin(az)];
const PLAN: Cam = { p: [0, 40, 0.01], t: [0, 0, 0], fov: 36, shift: 0, sweep: 0.3, ember: 0, dawn: 0 };
const HERO: Cam = { p: sph(-0.9, 0.42, 21, 0.4), t: [0, 1.9, 0], fov: 38, shift: 0.16, sweep: 1, ember: 0.7, dawn: 0.5 };
const ease = gsap.parseEase('expo.inOut');

export function colosseum(root: HTMLElement): Hero {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-col-gl]')!;
  const lines = [...root.querySelectorAll<HTMLElement>('[data-col-h] > span')];
  const ui = [...root.querySelectorAll<HTMLElement>('[data-col-ui]')];
  let arena: ReturnType<typeof createArena> | null = null;
  try { arena = createArena(canvas); } catch { root.classList.add('col--nogl'); }

  const pose: Pose = {
    pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 38, shift: 0, lift: 0, floor: 0, cells: 0, lib: 0, gate: -2, koth: 0,
    glow: 1, run: 1, lit: 0, sweep: 1, tint: new THREE.Color('#ffb25e'), dawn: 0.5, ember: 0.7,
  };
  const st = { intro: 1 };
  let t = 0, px = 0, tx = 0, py = 0, ty = 0;
  const draw = () => {
    if (!arena) return;
    const k = ease(st.intro), m = (a: number, b: number) => a + (b - a) * k;
    pose.pos.set(m(PLAN.p[0], HERO.p[0]), m(PLAN.p[1], HERO.p[1]), m(PLAN.p[2], HERO.p[2]));
    pose.tgt.set(m(PLAN.t[0], HERO.t[0]), m(PLAN.t[1], HERO.t[1]), m(PLAN.t[2], HERO.t[2]));
    pose.fov = m(PLAN.fov, HERO.fov); pose.shift = m(PLAN.shift, HERO.shift); pose.sweep = m(PLAN.sweep, HERO.sweep);
    pose.ember = m(PLAN.ember, HERO.ember); pose.dawn = m(PLAN.dawn, HERO.dawn);
    // the camera breathes round its pose and leans toward the pointer
    const yaw = Math.sin(t * 0.09) * 0.045 + px * 0.08;
    const dx = pose.pos.x - pose.tgt.x, dz = pose.pos.z - pose.tgt.z, c = Math.cos(yaw), s = Math.sin(yaw);
    pose.pos.x = pose.tgt.x + dx * c - dz * s; pose.pos.z = pose.tgt.z + dx * s + dz * c;
    pose.pos.y += (Math.sin(t * 0.13) * 0.12 - py * 0.4) * k;
    arena.render(pose, t, -1);
  };
  draw();
  new ResizeObserver(() => { arena?.resize(); draw(); }).observe(canvas);
  root.addEventListener('pointermove', (e) => {
    const r = root.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5;
  });
  const tick = (_t: number, dt: number) => {
    const s = Math.min(dt, 50) / 1000;
    t += s; px += (tx - px) * Math.min(1, s * 3); py += (ty - py) * Math.min(1, s * 3);
    draw();
  };

  let tl: gsap.core.Timeline | null = null;
  return {
    play() {
      tl?.kill();
      gsap.ticker.add(tick);
      st.intro = 0;
      tl = gsap.timeline()
        .to(st, { intro: 1, duration: 2.4, ease: 'none' }, 0)
        .fromTo(lines, { yPercent: 112 }, { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: { each: 0.09, ease: 'power1.in' } }, 1.05)
        .fromTo(ui, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08 }, 1.35);
    },
    stop() {
      tl?.kill(); tl = null;
      gsap.ticker.remove(tick);
      st.intro = 1; tx = ty = 0;
      gsap.set(lines, { yPercent: 0 }); gsap.set(ui, { autoAlpha: 1, y: 0 });
      draw();
    },
  };
}
