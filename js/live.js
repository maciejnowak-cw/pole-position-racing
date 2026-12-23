// The 3D circuits in the page headings, and the movement of cards and sections.
import { colorFor, RESERVE } from './teams.js';
import { TRACK_GEO } from './track-geo.js';
import { esc, driverLink, teamLogo } from './ui.js';
import { createStage } from './stage.js';
import { calm } from './motion.js';

/** Canvas for a 3D circuit. It goes inside the heading; the flat map stays in the page for the time before the canvas is drawn. */
export const canvas3d = () => '<canvas class="c3d" aria-hidden="true"></canvas>';

const raceCars = (race) => race.entries.map((e, i) => ({ name: e.driver, pts: e.pts, color: e.teamKey === RESERVE ? '#cbc5b8' : colorFor(e.teamKey, e.team), grid: e.grid || race.entries.length, rank: i + 1, dnf: e.dnf }));

/** The order on the road next to the circuit; every row slides to its place as the replay goes (initTower). It repeats
    the results table below in pictures, so screen readers and the Tab key skip it. */
export function tower(model, race) {
  const cars = raceCars(race), place = [...cars].sort((a, b) => a.grid - b.grid);
  return `<div class="tower" aria-hidden="true">
    <ol style="--n:${cars.length}">${race.entries.map((e, i) => `<li data-car="${esc(e.driver)}" style="--team:${cars[i].color};--at:${place.indexOf(cars[i])}"><b>${place.indexOf(cars[i]) + 1}</b><span class="team">${teamLogo(e.teamKey, '', e.team)}</span>${driverLink(model, e.driver, { flagOn: false }).replace('<a ', '<a tabindex="-1" ')}<small></small></li>`).join('')}</ol>
  </div>`;
}

function initTower(box, pick) {
  const el = box.querySelector('.tower');
  if (!el) return null;
  const list = el.querySelector('ol');
  const rows = new Map([...list.children].map((li) => [li.dataset.car, li]));
  let shown = '';
  list.addEventListener('pointerover', (e) => pick(e.target.closest('li')?.dataset.car || null));
  list.addEventListener('pointerleave', () => pick(null));
  return ({ phase, order }) => {
    const key = phase + order.map((c) => c.name + c.out).join();
    if (key === shown) return;
    shown = key;
    order.forEach((c, i) => {
      const li = rows.get(c.name);
      if (!li) return;
      const was = +li.style.getPropertyValue('--at'), gain = c.grid - (i + 1), end = li.lastElementChild;
      li.style.setProperty('--at', i);
      if (phase === 'race' && was !== i && !c.out) { li.classList.remove('up', 'down'); void li.offsetWidth; li.classList.add(i < was ? 'up' : 'down'); }
      li.classList.toggle('out', c.out || (phase === 'finish' && c.dnf));
      li.firstElementChild.textContent = i + 1;
      if (phase === 'finish') { end.textContent = c.dnf ? 'DNF' : c.pts ? `+${c.pts}` : ''; end.className = 'pts'; }
      else { end.textContent = c.out ? 'DNF' : gain ? `${gain > 0 ? '▲' : '▼'}${Math.abs(gain)}` : ''; end.className = c.out ? '' : gain > 0 ? 'gain' : 'drop'; }
    });
  };
}

/** Where `el` lies on the canvas. `tall`: in windows at least that wide it takes the canvas' whole height there; on phones
    it is a little wider than `el`. */
export const placeOf = (canvas, el, { tall = 0 } = {}) => (w, h) => {
  const c = canvas.getBoundingClientRect(), r = el.getBoundingClientRect(), x = r.left - c.left, y = r.top - c.top;
  if (!tall || (innerWidth >= 760 && innerWidth < tall)) return { x, y, w: r.width, h: r.height };
  return innerWidth < 760 ? { x: x - 16, y, w: r.width + 32, h: r.height } : { x: x - 24, y: 14, w: r.width + 48, h: h - 28 };
};

/** Replays the races in `box` one after another, from races[at]; onRace(i) when another one starts. While hold() is true
    (someone is reading the results) the next one waits. Returns show(i). */
export function initRace3d(box, map, races, { at = 0, area, hold, onRace } = {}) {
  const canvas = box?.querySelector('.c3d');
  if (!canvas || !TRACK_GEO[races[at]?.track]) return null;
  let i = at, wait = 0;
  const show = (n) => {
    clearTimeout(wait);
    if (!box.isConnected) return;
    i = (n + races.length) % races.length;
    onRace?.(i);
    stage.set(races[i].track, raceCars(races[i]));
  };
  const next = () => { wait = setTimeout(() => (hold?.() && box.isConnected ? next() : show(i + 1)), 1500); };
  const order = initTower(box, (name) => stage.pick(name));
  const stage = createStage(canvas, {
    code: races[i].track, cars: raceCars(races[i]), area: area || placeOf(canvas, map),
    onTick: order,
    onEnd: next,
  });
  box.classList.add('has-3d');
  return show;
}

/** A quiet circuit with a few lights lapping it, over the flat map: the track page. */
export function initLap3d(box, code, map) {
  const canvas = box?.querySelector('.c3d');
  if (!canvas || !TRACK_GEO[code]) return;
  const cars = Array.from({ length: 5 }, (_, i) => ({ name: `lap${i}`, color: '#ffc95f' }));
  createStage(canvas, { code, ambient: true, cars, area: placeOf(canvas, map, { tall: 760 }) });
  box.classList.add('has-3d');
}

/* The tilt eases towards the mouse frame by frame here, not with a CSS transition: Safari starts that one anew at every
   move of the mouse, so the card never got going. */
const tilted = new Map(); // card -> where it is (x, y) and where it is heading (tx, ty), in degrees
let tiltAt = 0;
function tiltTo(card, e) {
  for (const [el, a] of tilted) if (el !== card) a.tx = a.ty = 0;
  if (card) {
    const r = card.getBoundingClientRect(); // its middle stays put however it is tilted; its size is taken untilted
    const a = tilted.get(card) || { x: 0, y: 0 };
    const part = (d, size) => Math.max(-0.5, Math.min(0.5, d / size));
    a.tx = part(r.top + r.height / 2 - e.clientY, card.offsetHeight) * 7;
    a.ty = part(e.clientX - r.left - r.width / 2, card.offsetWidth) * 9;
    tilted.set(card, a);
  }
  if (tilted.size && !tiltAt) { tiltAt = performance.now(); requestAnimationFrame(tiltStep); }
}
function tiltStep(now) {
  const k = 1 - Math.exp(-Math.max(0, now - tiltAt) / 70);
  let moving = false;
  for (const [el, a] of tilted) {
    a.x += (a.tx - a.x) * k; a.y += (a.ty - a.y) * k;
    const near = Math.abs(a.tx - a.x) + Math.abs(a.ty - a.y) < 0.02;
    if (!el.isConnected || (near && !a.tx && !a.ty)) { el.style.transform = ''; tilted.delete(el); continue; }
    el.style.transform = `perspective(900px) rotateX(${a.x.toFixed(3)}deg) rotateY(${a.y.toFixed(3)}deg)`;
    moving ||= !near;
  }
  tiltAt = moving ? now : 0;
  if (moving) requestAnimationFrame(tiltStep);
}

// The entrance movement and a quick scroll get in each other's way (the page stutters and seems to jump), so scrolling
// quickly ends it at once: everything is simply there, as it is after the last of it has played. The bars of the
// rankings and charts still grow when they are reached: that changes nothing in the layout (see bb-run, bar-grow).
let scrollAt = 0, scrollPos = 0;
function settleOnScroll() {
  const now = performance.now(), gap = now - scrollAt, moved = Math.abs(scrollY - scrollPos);
  if (gap < 4) return;
  scrollAt = now; scrollPos = scrollY;
  if (gap > 150 || moved / gap < 1) return; // pixels per millisecond
  for (const el of document.querySelectorAll('.rise, :is(.rec-list, .podium, .grid-flow).wait-view')) el.classList.remove('rise', 'wait-view');
  for (const a of document.getAnimations()) {
    const el = a.effect?.target;
    if (a instanceof CSSTransition || !el?.closest?.('main') || el.closest('.fact, .hero, .board, .chart')) continue;
    if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish();
  }
  document.dispatchEvent(new Event('ppr-settle')); // the counting numbers, see animateCounters in views.js
}

/** After every page: sections glide in as they come into view, cards tilt towards the mouse. */
export function initLive(root, { soft } = {}) {
  if (!soft && !calm() && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((list) => {
      for (const { target, isIntersecting } of list) {
        if (!isIntersecting) continue;
        io.unobserve(target);
        if (!target.classList.contains('rise')) continue; // already shown, see settleOnScroll
        target.classList.remove('rise');
        target.animate([{ opacity: 0, translate: '0 26px' }, { opacity: 1, translate: '0 0' }], { duration: 650, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      }
    }, { rootMargin: '0px 0px -7% 0px' });
    for (const el of root.querySelectorAll('.block, .team-card, .track-card')) { el.classList.add('rise'); io.observe(el); }
  }
  if (root.dataset.tilt) return;
  root.dataset.tilt = '1';
  addEventListener('scroll', settleOnScroll, { passive: true });
  root.addEventListener('pointermove', (e) => tiltTo(e.pointerType === 'mouse' && !calm() ? e.target.closest('.team-card, .track-card, .race-card-click') : null, e), { passive: true });
  root.addEventListener('pointerleave', () => tiltTo(null));
}
