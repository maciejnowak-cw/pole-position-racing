// Movement on the pages: swipes, the rotating fact, and
// everything that plays once when it scrolls into view. All of it stays still with "reduce motion" on.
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

/** Touch screens: calls back with the element matching `sel` in `box` once a finger has rested on it for a moment, and
    with null when the finger is lifted. In between it stays the same one, wherever the finger or the element goes, and has
    the class "held". Lifting the finger is then no tap; a quick tap and scrolling the page work as usual. */
export function onHold(box, sel, change) {
  let held = null, timer = 0, x = 0, y = 0, lifted = -1e9;
  const drop = () => {
    clearTimeout(timer);
    if (!held) return false;
    held.classList.remove('held');
    held = null; lifted = performance.now();
    change(null);
    return true;
  };
  box.classList.add('can-hold'); // no text selection or link preview (style.css)
  box.addEventListener('touchstart', (e) => {
    drop();
    const el = e.target.closest(sel);
    if (!el || e.touches.length > 1) return;
    x = e.touches[0].clientX; y = e.touches[0].clientY;
    timer = setTimeout(() => { held = el; el.classList.add('held'); change(el); }, 220);
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (held) { // no scrolling, pull to refresh or page swipe meanwhile
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
    } else if (Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 10) clearTimeout(timer);
  }, { passive: false });
  box.addEventListener('touchend', (e) => {
    if (!drop()) return;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
  });
  box.addEventListener('touchcancel', drop);
  box.addEventListener('click', (e) => { if (performance.now() - lifted < 400) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  // The browser's own long-press menu would end the hold.
  box.addEventListener('contextmenu', (e) => { if (held || e.pointerType === 'touch') e.preventDefault(); });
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
  for (const el of root.querySelectorAll('.grid-flow, .hof-legends > li, .board, .st-records .rec-list')) { el.classList.add('wait-view'); io.observe(el); }
}

/** Slides an element in from the side the page moved towards (dir 1: from the right). */
export function slideIn(el, dir, px = 24) {
  if (!calm()) el.animate([{ opacity: 0, translate: `${dir * px}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
}

/* ---------- Home: the rotating fact ---------- */
const FACT_MS = 9000; // how long each one stays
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
    const limit = all.toSorted((a, b) => a - b)[Math.floor(all.length * 0.7)];
    fits = all.map((x) => x <= limit + 1);
    const h = Math.max(limit, all[order[n]]);
    probe.remove();
    probe.replaceChildren();
    body.style.minHeight = `${h}px`;
  };
  // A random order that starts with the fact on screen.
  const order = cards.map((_, i) => i).filter((i) => i !== at);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  order.unshift(at);
  let n = 0, width = 0;
  new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; measure(); } }).observe(box);
  document.fonts?.ready.then(() => { if (box.isConnected) measure(); });
  let busy = false, time = 0;
  const tell = (ms) => { time = ms; bar.style.transform = `scaleX(${Math.min(1, ms / FACT_MS)})`; };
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
    tell(0); // the bar starts over
    busy = false;
  };
  onSwipe(box, go);
  if (calm()) return;
  // The bar is the clock: it stops under the mouse, while a link has focus and when the card is off screen. It is drawn
  // here frame by frame: a CSS animation, paused, jumped back from where the browser had already drawn it.
  const held = matchMedia('(hover: hover)').matches ? ':hover, :focus-within, .paused' : ':focus-within, .paused';
  let frame = 0, before = 0;
  const step = (now) => {
    if (!box.isConnected) return;
    if (before && !busy && !box.matches(held)) {
      tell(time + Math.min(100, now - before));
      if (time >= FACT_MS) go(1);
    }
    before = now;
    frame = requestAnimationFrame(step);
  };
  new IntersectionObserver((list) => {
    cancelAnimationFrame(frame);
    before = 0;
    if (list.at(-1).isIntersecting) frame = requestAnimationFrame(step);
  }).observe(box);
  box.addEventListener('click', (e) => { if (!e.target.closest('a')) box.classList.toggle('paused'); });
}

/* ---------- Race page ---------- */
/** Race page: the circuit's name stays in one line; where its column is too narrow, flag and name shrink together.
    The country under the circuit's name is never wider than the name: a slightly smaller print does for most, the rest
    takes two lines. Phones have the room beside the name, so there it stays in one line, as long as it is. */
export function fitHeading(box) {
  const name = box?.querySelector('h1 > span:last-child'), country = box?.querySelector('.lead span');
  if (!name || !country) return;
  const width = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
  const col = box.parentElement;
  const fit = () => {
    col.style.removeProperty('--fit');
    const over = col.clientWidth / box.querySelector('h1').scrollWidth;
    if (over < 1) col.style.setProperty('--fit', Math.floor(over * 1000) / 1000);
    const st = country.style;
    st.cssText = 'white-space: nowrap';
    if (matchMedia('(width < 760px)').matches) return;
    const room = width(name) - 1;
    let k = room / width(country);
    if (k < 0.8) {
      st.cssText = 'width: min-content'; // as wide as its longest word
      k = room / country.getBoundingClientRect().width;
      st.cssText = 'text-wrap: balance';
    }
    if (k < 1) st.fontSize = `${k}em`;
    st.maxWidth = `${room + 1}px`;
  };
  new ResizeObserver(fit).observe(col);
  document.fonts?.ready.then(fit);
  fit();
}

/* From the grid to the flag */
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
    // Under the mouse or a resting finger for a moment; a click or tap keeps the driver picked until the next one.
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
    onHold(box, '[data-i]', (el) => show(el?.dataset.i ?? kept)); // before the click below, which it stops after a hold
    box.addEventListener('click', (e) => {
      const i = of(e);
      kept = i === kept ? null : i;
      for (const b of box.querySelectorAll('button[data-i]')) b.setAttribute('aria-pressed', b.dataset.i === kept);
      show(kept);
    });
  }
}
