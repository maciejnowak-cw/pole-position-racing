// Movement on the pages: swipes, the rotating fact, the changing hero track, the name in the top bar and
// everything that plays once when it scrolls into view. All of it stays still with "reduce motion" on.
import { TRACK_GEO } from './track-geo.js';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** True when the finger is on something that scrolls sideways by itself (a wide table, a row of cards). */
function inSideScroller(el, stop) {
  for (let n = el instanceof Element ? el : null; n && n !== stop && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
  }
  return false;
}

/** Calls back with 1 (finger moved left: next) or -1 (right: previous) after a clear sideways swipe on `box`. */
export function onSwipe(box, go) {
  let x = 0, y = 0, on = false;
  box.addEventListener('touchstart', (e) => {
    const p = e.touches[0];
    // The screen's edges belong to the phone's own back gesture.
    on = e.touches.length === 1 && p.clientX > 28 && p.clientX < innerWidth - 28 && !inSideScroller(e.target, box);
    x = p.clientX; y = p.clientY;
  }, { passive: true });
  box.addEventListener('touchcancel', () => { on = false; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (!on || e.touches.length) return;
    on = false;
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.8) go(dx < 0 ? 1 : -1, e);
  }, { passive: true });
}

/** Adds "in-view" to each element once it is on screen; until then it has "wait-view" (see style.css). */
export function initReveals(root) {
  if (calm() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) {
      if (!isIntersecting) continue;
      target.classList.replace('wait-view', 'in-view');
      io.unobserve(target);
    }
  }, { threshold: 0.3 });
  for (const el of root.querySelectorAll('.podium, .grid-flow, .milestones > li, .hof-legends > li')) { el.classList.add('wait-view'); io.observe(el); }
}

/** Slides an element in from the side the page moved towards (dir 1: from the right). */
export function slideIn(el, dir, px = 24) {
  if (!calm()) el.animate([{ opacity: 0, translate: `${dir * px}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
}

/* ---------- Home: the rotating fact ---------- */
/** cards: every fact as HTML; `at` is the one shown first; `shown(i)` tells the page which one is up now. */
export function rotateFacts(box, cards, at, shown) {
  const body = box?.querySelector('.fact-body'), bar = box?.querySelector('.fact-bar');
  if (!body || cards.length < 2) return;
  // One height for all of them, so the page below never moves. The few longest ones are left out of the rotation:
  // they would make the card tall and mostly empty the rest of the time.
  let fits = cards.map(() => true);
  const probe = document.createElement('div');
  probe.className = 'fact-body fact-probe';
  probe.setAttribute('aria-hidden', 'true');
  probe.inert = true;
  const measure = () => {
    probe.innerHTML = cards.map((c) => `<div>${c}</div>`).join('');
    box.append(probe);
    const all = [...probe.children].map((x) => x.offsetHeight);
    const limit = [...all].sort((a, b) => a - b)[Math.floor(all.length * 0.7)];
    fits = all.map((x) => x <= limit + 1);
    const h = Math.max(limit, all[order[n]]);
    probe.remove();
    probe.innerHTML = '';
    body.style.minHeight = `${h}px`;
  };
  // A random order that starts with the fact on screen.
  const order = cards.map((_, i) => i).filter((i) => i !== at);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  order.unshift(at);
  let n = 0, width = 0;
  new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; measure(); } }).observe(box);
  document.fonts?.ready.then(() => { if (box.isConnected) measure(); });
  let busy = false;
  const go = async (dir) => {
    if (busy) return;
    busy = true;
    let tries = order.length;
    do n = (n + dir + order.length) % order.length; while (!fits[order[n]] && --tries);
    if (!calm()) await body.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${dir * -20}px 0` }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    body.innerHTML = cards[order[n]];
    for (const a of body.getAnimations()) a.cancel();
    slideIn(body, dir, 20);
    shown(order[n]);
    bar.classList.remove('run');
    void bar.offsetWidth; // the bar starts over
    bar.classList.add('run');
    busy = false;
  };
  onSwipe(box, go);
  if (calm()) return;
  // The bar is the clock: it stops under the mouse, while a link has focus and when the card is off screen.
  bar.addEventListener('animationend', () => go(1));
  bar.classList.add('run');
  new IntersectionObserver(([e]) => box.classList.toggle('off-screen', !e.isIntersecting)).observe(box);
  box.addEventListener('click', (e) => { if (!e.target.closest('a')) box.classList.toggle('paused'); });
}

/* ---------- Home: the hero track turns into the season's next track ---------- */
const POINTS = 220;
const shapes = new Map();
/** The outline as evenly spaced points that begin at the start line, so any two tracks can blend into each other. */
function shape(code) {
  if (shapes.has(code)) return shapes.get(code);
  const g = TRACK_GEO[code];
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', g.d);
  const len = p.getTotalLength();
  let pts = Array.from({ length: POINTS }, (_, i) => { const q = p.getPointAtLength((len * i) / POINTS); return [q.x, q.y]; });
  const [sx, sy] = g.start;
  let first = 0, best = Infinity;
  pts.forEach(([x, y], i) => { const d = (x - sx) ** 2 + (y - sy) ** 2; if (d < best) { best = d; first = i; } });
  pts = [...pts.slice(first), ...pts.slice(0, first)];
  const s = { pts, vb: g.vb.split(' ').map(Number), start: g.start };
  shapes.set(code, s);
  return s;
}
const mix = (a, b, k) => a + (b - a) * k;
function morph(svg, from, to, done) {
  const a = shape(from), b = shape(to), g = TRACK_GEO[to];
  const paths = svg.querySelectorAll('path'), mark = svg.querySelector('g');
  const turn = ((b.start[2] - a.start[2] + 540) % 360) - 180; // the short way round
  const t0 = performance.now(), dur = 1100;
  const step = (now) => {
    if (!svg.isConnected) return;
    const x = Math.min(1, Math.max(0, (now - t0) / dur)), k = x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
    const last = x === 1;
    const d = last ? g.d : `M${a.pts.map(([px, py], i) => `${mix(px, b.pts[i][0], k).toFixed(1)} ${mix(py, b.pts[i][1], k).toFixed(1)}`).join('L')}Z`;
    svg.setAttribute('viewBox', last ? g.vb : a.vb.map((v, i) => mix(v, b.vb[i], k).toFixed(1)).join(' '));
    for (const p of paths) p.setAttribute('d', d);
    mark.setAttribute('transform', `translate(${mix(a.start[0], b.start[0], k)} ${mix(a.start[1], b.start[1], k)}) rotate(${a.start[2] + turn * k + 90})`);
    if (last) done(); else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/** stops: [{ code, caption }] in the order shown; the first is already on screen. */
export function heroTour(box, stops) {
  const svg = box?.querySelector('svg.trackmap'), cap = box?.querySelector('.hero-cap');
  const list = stops.filter((s) => TRACK_GEO[s.code]);
  if (!svg || !cap || list.length < 2 || calm()) return;
  let i = 0, seen = true;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(svg);
  const next = () => {
    if (!box.isConnected) return;
    // Waits while the pointer is on it, the tab is hidden, the hero is off screen or hidden (phones).
    if (document.hidden || !seen || !svg.getClientRects().length || box.matches(':hover, :focus-within')) { setTimeout(next, 1500); return; }
    const from = list[i], to = list[i = (i + 1) % list.length];
    svg.classList.remove('trackmap-hover', 'trackmap-draw');
    cap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
    morph(svg, from.code, to.code, () => {
      svg.classList.add('trackmap-hover');
      cap.innerHTML = to.caption;
      if (to.label) svg.setAttribute('aria-label', to.label);
      for (const a of cap.getAnimations()) a.cancel();
      cap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350 });
      setTimeout(next, 6500);
    });
  };
  setTimeout(next, 8000); // the opening draw, then time to read the caption
}

/* ---------- Race page: from the grid to the flag ---------- */
export function initGridFlow(root) {
  for (const box of root.querySelectorAll('.grid-flow')) {
    const svg = box.querySelector('svg'), lines = [...svg.querySelectorAll('path')], rows = lines.length;
    const lay = () => {
      const w = svg.clientWidth, h = svg.clientHeight;
      if (!w || !h) return;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const y = (n) => ((+n + 0.5) * h) / rows;
      for (const p of lines) p.setAttribute('d', `M4 ${y(p.dataset.a)}C${w * 0.45} ${y(p.dataset.a)} ${w * 0.55} ${y(p.dataset.b)} ${w - 4} ${y(p.dataset.b)}`);
    };
    new ResizeObserver(lay).observe(svg);
    lay();
    // Under the mouse for a moment; a click or tap keeps the driver picked until the next one.
    let kept = null;
    const show = (i) => {
      box.classList.toggle('picked', i != null);
      for (const el of box.querySelectorAll('[data-i]')) el.classList.toggle('on', el.dataset.i === i);
      if (i != null) box.classList.remove('wait-view', 'in-view'); // drawn: moving a line must not draw it again
      if (i != null) svg.append(svg.querySelector(`path[data-i="${i}"]`)); // on top of the others
    };
    const of = (e) => e.target.closest?.('[data-i]')?.dataset.i ?? null;
    box.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') show(of(e) ?? kept); });
    box.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(kept); });
    box.addEventListener('click', (e) => {
      const i = of(e);
      kept = i === kept ? null : i;
      for (const b of box.querySelectorAll('button[data-i]')) b.setAttribute('aria-pressed', b.dataset.i === kept);
      show(kept);
    });
  }
}

/* ---------- The profile's name in the top bar once its heading has scrolled away ---------- */
let headIO = null;
export function initHeadName(main, header) {
  const slot = header.querySelector('.head-name');
  headIO?.disconnect();
  header.classList.remove('has-name');
  const h1 = main.querySelector(':is(.driver-head, .team-head) h1');
  if (!h1) return;
  const pic = main.querySelector('.driver-head .flag-xl .flag, .team-head .tlogo-xl')?.cloneNode(true);
  if (pic) { pic.classList.remove('tlogo-xl'); pic.removeAttribute('title'); }
  const name = document.createElement('span');
  name.textContent = h1.textContent;
  slot.replaceChildren(...(pic ? [pic] : []), name);
  headIO = new IntersectionObserver(([e]) => header.classList.toggle('has-name', !e.isIntersecting && e.boundingClientRect.top < header.offsetHeight),
    { rootMargin: `-${header.offsetHeight}px 0px 0px 0px` });
  headIO.observe(h1);
}
