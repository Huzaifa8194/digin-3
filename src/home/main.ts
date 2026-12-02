// Homepage: radar (signature), windows onto the product websites inside the chapters, sweep reveals, inquiry form.
import '../site-dark';
import './home.css';
import '../inquiry';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { bootDark } from '../site-dark';
import { isTouch, onPage, prefersReducedMotion } from '../engine';
import { startRadar } from './radar';
import { startCore } from './core3d';
import { startSelfCheck } from './selfcheck';
import { home } from './state';

// Product cards are windows onto the product websites: each plays a short loop recorded from the
// real page (public/home/sites/<site>.mp4, made by tools/record-site-posters.mjs). A loop loads only
// when its card nears the screen, plays while it is on screen, plays faster under the pointer and
// stops with the Pause motion button. Clicking opens the window out to the full screen and lands
// on the site, so the visitor arrives from the frame they were watching.
function startCards() {
  onPage(() => {
    const reduced = prefersReducedMotion();
    const motionBtn = document.querySelector<HTMLButtonElement>('[data-motion]');
    document.querySelectorAll<HTMLAnchorElement>('a[data-card]').forEach((card) => {
      const video = card.querySelector<HTMLVideoElement>('video[data-site]');
      if (!video) return;
      if (reduced) return; // the poster stays: a still of the real page
      let visible = false;
      const sync = () => {
        if (visible && !home.paused) {
          if (!video.src) { video.src = `/home/sites/${video.dataset.site}.mp4`; video.load(); }
          video.play().catch(() => {});
        } else video.pause();
      };
      ScrollTrigger.create({ trigger: card, start: 'top bottom+=240', end: 'bottom top-=120', onToggle: (s) => { visible = s.isActive; sync(); } });
      motionBtn?.addEventListener('click', sync);
      if (!isTouch()) {
        const rate = { v: 1 };
        const to = (v: number) => gsap.to(rate, { v, duration: 0.4, overwrite: true, onUpdate: () => { video.playbackRate = rate.v; } });
        card.addEventListener('pointerenter', () => to(1.8));
        card.addEventListener('pointerleave', () => to(1));
      }
      card.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        enterSite(card, video);
      });
    });
  });
}

/** The window grows to fill the screen from the frame on show, then the browser goes to the site. */
function enterSite(card: HTMLAnchorElement, video: HTMLVideoElement) {
  const view = card.querySelector<HTMLElement>('.hm-win__view') ?? video;
  const r = view.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'hm-enter';
  layer.setAttribute('aria-hidden', 'true');
  const still = document.createElement('canvas');
  still.width = video.videoWidth || 960; still.height = video.videoHeight || 720;
  try {
    if (video.readyState >= 2) still.getContext('2d')!.drawImage(video, 0, 0, still.width, still.height);
    else layer.style.backgroundImage = `url(${video.poster})`;
  } catch { layer.style.backgroundImage = `url(${video.poster})`; }
  layer.appendChild(still);
  document.body.appendChild(layer);
  gsap.set(layer, { left: r.left, top: r.top, width: r.width, height: r.height, borderRadius: 10 });
  video.pause();
  const go = () => { location.href = card.href; };
  gsap.timeline({ onComplete: go })
    .to(layer, { left: 0, top: 0, width: innerWidth, height: innerHeight, borderRadius: 0, duration: 0.75, ease: 'expo.inOut' })
    .to(still, { opacity: 0.35, duration: 0.25, ease: 'none' }, '-=0.15');
  // coming back with the browser's back button restores this page from cache: drop the layer
  addEventListener('pageshow', (ev) => { if (ev.persisted) layer.remove(); }, { once: true });
}

// Sweep reveals: product cards open along an angle as they arrive, like the beam passing.
function startSweeps() {
  onPage(() => {
    document.querySelectorAll<HTMLElement>('[data-sweep]').forEach((el) => {
      ScrollTrigger.create({ trigger: el, start: 'top 85%', once: true, onEnter: () => el.classList.add('is-in') });
    });
  });
}

bootDark(() => {
  startRadar();
  startCore();
  startCards();
  startSweeps();
  startSelfCheck();
});
