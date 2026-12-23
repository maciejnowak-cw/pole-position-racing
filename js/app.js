// App shell: routing, navigation, language switch and silent background refresh of sheet data.
import { t, lang, setLang, fmt } from './i18n.js';
import { readCache, fetchTexts, buildModel } from './data.js';
import { TRACK_COUNTRY } from './countries.js';
import { initTooltip, initCharts, initTableFilters, initTableSort, initStickyHeads, esc, SOCIAL, socialIcon } from './ui.js';
import * as V from './views.js';
import { TRACK_GEO } from './track-geo.js';
import { initSearch, openSearch } from './search.js';
import { initDriverPreview } from './preview.js';
import { initReveals, initHeadName, onSwipe } from './motion.js';

const DEFAULT_CFG = { sheetId: '1ZKXUxp4XcILifPl248RttwhjkGJ9x0QCeURABEcNGnI', refreshMinutes: 5, links: {} };

const main = document.getElementById('main');
const header = document.querySelector('.site-header');
const inner = header.querySelector('.header-inner');
const menu = document.getElementById('site-menu');
const menuBtn = header.querySelector('.menu-button');
// Installed app (home-screen PWA): phones get the bottom dock; in a browser tab a menu button in the top bar instead.
const isPwa = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
document.documentElement.classList.toggle('pwa', isPwa());

let cfg = DEFAULT_CFG;
let model = null;
let texts = null;
let dataTime = 0;
let lastFetch = 0;
let fetchFailed = false;
let pending = false;

const NAV = [
  ['', 'nav.home'], ['standings', 'nav.standings'], ['goat', 'nav.goat'],
  ['teams', 'nav.teams'], ['tracks', 'nav.tracks'], ['hall-of-fame', 'nav.hof'],
  ['stats', 'nav.stats'],
];
// Detail pages highlight their parent section in the menu.
const SECTION = { seasons: 'hall-of-fame', drivers: 'goat', driver: 'goat', team: 'teams', track: 'tracks', season: 'standings', race: 'standings', calendar: 'standings' };

const ROUTES = [
  [/^$/, () => V.home(model, cfg)],
  [/^standings(?:\/(\w+))?$/, (tab) => V.season(model, model.currentSeason, { standings: true, tab })],
  [/^seasons$/, () => V.hallOfFame(model)], // old link to the removed Champions page
  [/^season\/(\d+)(?:\/(\w+))?$/, (n, tab) => V.season(model, n, { tab })],
  [/^goat$/, () => V.goat(model)],
  [/^drivers$/, () => V.goat(model)], // old link to the removed drivers list
  [/^stats$/, () => V.stats(model)],
  [/^driver\/(.+)$/, (n) => V.driver(model, n)],
  [/^compare(?:\/.*)?$/, () => V.goat(model)], // old links to the removed compare page
  [/^teams$/, () => V.teams(model)],
  [/^team\/(.+)$/, (k) => V.team(model, k)],
  [/^tracks$/, () => V.tracks(model)],
  [/^track\/(.+)$/, (c) => V.track(model, c)],
  [/^calendar(?:\/(\d+))?$/, (n) => V.season(model, model.seasons.has(+n) ? n : model.currentSeason, { tab: 'calendar' })], // old calendar links
  [/^race\/(\d+)$/, (id) => V.race(model, id)],
  [/^hall-of-fame$/, () => V.hallOfFame(model)],
];

const path = () => location.hash.replace(/^#\/?/, '').replace(/\/$/, '');
// The home page has a clean address (…/pole-position-racing/, no "#/"); every other page keeps its #/ address.
const navHref = (p) => (p ? `#/${p}` : './');
// An old "#/" or bare "#" address becomes the clean one, without a new history entry.
const cleanHome = () => { if (location.hash && !path()) history.replaceState(history.state, '', location.pathname + location.search); };

/* ---------- Navigation ---------- */
function buildNav() {
  const links = NAV.map(([p, key]) => `<li><a href="${navHref(p)}" data-nav="${p}">${esc(t(key))}</a></li>`);
  if (cfg.links?.rules) links.push(`<li><a href="${esc(cfg.links.rules)}" target="_blank" rel="noopener" class="ext">${esc(t('nav.rules'))}</a></li>`);
  if (cfg.links?.discord) links.push(`<li><a href="${esc(cfg.links.discord)}" target="_blank" rel="noopener" class="ext">${esc(t('nav.discord'))}</a></li>`);
  menu.innerHTML = links.join('');
  buildDock();
  header.querySelector('nav').setAttribute('aria-label', t('nav.primary'));
  menuBtn.querySelector('span').textContent = t('nav.menu');
  const sb = header.querySelector('.search-button');
  sb.setAttribute('aria-label', t('search.open'));
  sb.title = `${t('search.open')} (Ctrl+K)`;
  document.querySelector('.skip').textContent = t('nav.skip');
  const lg = header.querySelector('.lang');
  lg.setAttribute('aria-label', t('nav.lang'));
  for (const b of lg.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
  buildFooter();
  markCurrent();
  layoutNav(true);
}

/* Phones: the sections live in a dock of icons at the bottom instead of the top menu. */
const DOCK_ICONS = {
  '': '<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
  standings: '<rect x="5" y="6" width="14" height="13.5" rx="2"/><path d="M15 4v3.5M9 4v3.5M5 10.5h14M9 15h1.5M13.5 15h1.5"/>',
  goat: '<path d="M14 19a6 6 0 0 0-12 0"/><circle cx="8" cy="9" r="4"/><path d="M22 19a6 6 0 0 0-6-6 4 4 0 1 0 0-8"/>',
  teams: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/>',
  tracks: '<path d="M6.5 21V4M6.5 4h11l-2 4 2 4h-11"/>', // shifted right so the flag sits centred
  'hall-of-fame': '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4"/>',
  stats: '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>',
  more: '<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>',
};
// Sections behind the "more" button (three lines) at the end of the dock.
const DOCK_MORE = ['hall-of-fame', 'stats'];
// A row of options you can slide a finger along: the highlight follows the finger and lifting it picks the option
// under it, like the tab bars of phone apps (the dock, the language switch). A plain tap still works as before.
// over(el) shows which option is under the finger (null when the slide ends); the pick is a click on that option.
// move(x), if given, gets the finger's position on every move (null when the slide ends).
function slideSelect(box, getItems, over, move) {
  let startX = 0, startY = 0, dragging = false, current = null;
  // The option nearest to the finger (by its middle), so letting go between two picks the closer one.
  const under = (x) => {
    let best = null, dist = Infinity;
    for (const el of getItems()) {
      const r = el.getBoundingClientRect(), d = Math.abs(x - (r.left + r.width / 2));
      if (d < dist) { best = el; dist = d; }
    }
    return best;
  };
  const mark = (el) => { if (el !== current) { current = el; over(el); } };
  const end = () => { dragging = false; box.classList.remove('dragging'); mark(null); move?.(null); };
  box.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) return;
    startX = e.touches[0].clientX; startY = e.touches[0].clientY; dragging = false;
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    const { clientX: x, clientY: y } = e.touches[0];
    if (!dragging) {
      if (Math.abs(x - startX) < 10 || Math.abs(x - startX) < Math.abs(y - startY)) return;
      dragging = true;
      box.classList.add('dragging');
    }
    e.preventDefault();
    mark(under(x));
    move?.(x);
  }, { passive: false });
  box.addEventListener('touchend', (e) => {
    if (!dragging) return;
    e.preventDefault(); // no extra click from the lifted finger: the option is picked here
    const target = current;
    end();
    target?.click();
  });
  box.addEventListener('touchcancel', end);
}

// Dock: one gold pill glides under the finger, across the gaps between icons too, and the icon under it turns gold
// (classes for style.css); sliding onto the open section changes nothing.
function initDockDrag(dock) {
  let last = null;
  const items = () => [...dock.querySelectorAll(':scope > a, :scope > .dock-more-btn')];
  // A slide (e.g. one starting on the "more" button while its sheet is open) closes the sheet first, so the
  // pill follows the finger and the icon it ends on opens its page instead of the sheet holding on to the pill.
  dock.addEventListener('touchmove', () => {
    if (dock.classList.contains('dragging')) dock.querySelector('.dock-more:popover-open')?.hidePopover();
  }, { passive: true });
  slideSelect(dock, items, (el) => {
    last?.classList.remove('drag-over');
    last = el;
    el?.classList.add('drag-over');
  }, (x) => placeDockPill({ x })); // x null when the slide ends: back to the open section (or on to the picked one)
  new ResizeObserver(() => placeDockPill({ animate: false })).observe(dock);
  dock.addEventListener('click', (e) => { // a slide that ends on the open section: no reload of the same page
    const a = e.target.closest('a[aria-current="page"]');
    if (a && !e.isTrusted) e.preventDefault();
  }, true);
}

let dockDir = null; // 'tab-left' / 'tab-right' while a dock tap's navigation is on its way
function buildDock() {
  const dock = document.querySelector('.dock');
  dock.setAttribute('aria-label', t('nav.primary'));
  // Icons only; the full section name is the link's accessible name and its tooltip.
  const icon = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${DOCK_ICONS[p] || ''}</svg>`;
  const main = NAV.filter(([p]) => !DOCK_MORE.includes(p));
  const more = NAV.filter(([p]) => DOCK_MORE.includes(p));
  dock.innerHTML = main.map(([p, key]) => `<a href="${navHref(p)}" data-nav="${p}" aria-label="${esc(t(key))}" title="${esc(t(key))}">${icon(p)}</a>`).join('')
    + `<button type="button" class="dock-more-btn" popovertarget="dock-more" aria-label="${esc(t('nav.more'))}" title="${esc(t('nav.more'))}">${icon('more')}</button>
    <span class="dock-pill" aria-hidden="true"></span>
    <div class="dock-more" id="dock-more" popover>${more.map(([p, key]) => `<a href="${navHref(p)}" data-nav="${p}">${icon(p)}<span>${esc(t(key))}</span></a>`).join('')}</div>`;
  // The tapped icon lights up on the tap itself, before the address changes and the page is drawn.
  if (!dock.dataset.ready) dock.addEventListener('click', (e) => { // buildDock runs again on a language change
    const a = e.target.closest('a[data-nav]');
    if (!a || e.defaultPrevented) return;
    // Which way along the dock the tap went: the new page slides in from that side (see onNav, style.css).
    const slot = (el) => (el?.closest('.dock-more') ? dock.querySelector('.dock-more-btn') : el);
    const items = [...dock.querySelectorAll(':scope > a, :scope > .dock-more-btn')];
    const from = items.indexOf(slot(dock.querySelector('a[aria-current="page"]'))), to = items.indexOf(slot(a));
    dockDir = from < 0 || to === from ? (a.getAttribute('aria-current') ? null : 'tab-right') : to > from ? 'tab-right' : 'tab-left';
    for (const x of dock.querySelectorAll('[aria-current]')) x.removeAttribute('aria-current');
    a.setAttribute('aria-current', 'page');
    dock.querySelector('.dock-more:popover-open')?.hidePopover(); // a main icon picked while the sheet is open
    dock.querySelector('.dock-more-btn').classList.toggle('is-current', DOCK_MORE.includes(a.dataset.nav));
    placeDockPill(); // the gold pill glides over from the previous icon
  });
  if (!dock.dataset.ready) initDockDrag(dock);
  dock.dataset.ready = '';
  const pop = dock.querySelector('.dock-more');
  pop.addEventListener('click', (e) => { if (e.target.closest('a')) pop.hidePopover(); });
  pop.addEventListener('toggle', (e) => {
    dock.querySelector('.dock-more-btn').setAttribute('aria-expanded', e.newState === 'open');
    placeDockPill();
  });
}

function markCurrent() {
  const first = path().split('/')[0];
  const sec = SECTION[first] || first;
  for (const a of document.querySelectorAll('.site-menu [data-nav], .dock [data-nav]')) {
    if (a.dataset.nav === sec) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  // The "more" button lights up while one of the sections behind it is open.
  document.querySelector('.dock-more-btn')?.classList.toggle('is-current', DOCK_MORE.includes(sec));
  placeDockPill();
}

// The dock's gold pill sits under the open section's icon and glides to the next one when it changes
// (a tap, a slide, browser back). x: a position to put it at instead (under the finger while sliding).
function placeDockPill({ animate = true, x = null } = {}) {
  const dock = document.querySelector('.dock');
  const pill = dock?.querySelector('.dock-pill');
  if (!pill || !dock.offsetWidth) return;
  if (!pill.style.translate) animate = false; // first placement (page load, dock rebuilt): no slide in from the edge
  const els = [...dock.querySelectorAll(':scope > a, :scope > .dock-more-btn')];
  const base = dock.getBoundingClientRect().left + dock.clientLeft; // the pill's left: 0, inside the border
  const first = els[0].getBoundingClientRect(), w = first.width;
  let left;
  if (x != null) {
    // Centred on the finger but kept between the first and last icon.
    left = Math.min(els.at(-1).getBoundingClientRect().right - base - w, Math.max(first.left - base, x - base - w / 2));
  } else {
    // While the "more" sheet is open the pill sits on its button; it goes back when the sheet closes.
    const cur = (dock.querySelector('.dock-more:popover-open') && dock.querySelector(':scope > .dock-more-btn'))
      || dock.querySelector(':scope > a[aria-current="page"], :scope > .dock-more-btn.is-current');
    pill.classList.toggle('on', !!cur);
    if (!cur) return;
    left = cur.getBoundingClientRect().left - base;
  }
  if (!animate) pill.classList.add('no-anim');
  pill.style.width = `${w}px`;
  pill.style.translate = `${left}px 0`;
  if (x != null) pill.classList.add('on');
  if (!animate) { void pill.offsetWidth; pill.classList.remove('no-anim'); }
}

// Inline navigation when every link fits on one row, popover menu otherwise (no hard-coded breakpoint).
let lastWidth = 0;
function layoutNav(force = false) {
  const width = header.clientWidth;
  const wide = header.classList.contains('is-wide');
  if (!force && !wide && width <= lastWidth) { lastWidth = width; return; }
  lastWidth = width;
  const wasOpen = menu.matches(':popover-open');
  header.classList.add('is-wide', 'is-measuring', 'nav-ready');
  menu.removeAttribute('popover');
  // Phones always use the popover menu (in a browser tab its button sits in the top-right corner).
  const fits = !matchMedia('(width < 760px)').matches && inner.scrollWidth <= inner.clientWidth + 1;
  if (!fits) {
    header.classList.remove('is-wide');
    menu.setAttribute('popover', 'auto');
    if (wasOpen) menu.showPopover?.();
  }
  requestAnimationFrame(() => header.classList.remove('is-measuring'));
}

/* Footer: logo, quick links, social links. */
function buildFooter() {
  const box = document.getElementById('footer');
  const social = SOCIAL.filter(([key]) => cfg.social?.[key])
    .map(([key, name]) => `<li><a class="footer-${key}" href="${esc(cfg.social[key])}" target="_blank" rel="noopener" title="${name}">${socialIcon(key)}<span>${name}</span></a></li>`);
  if (cfg.links?.rules) social.push(`<li><a href="${esc(cfg.links.rules)}" target="_blank" rel="noopener">${esc(t('nav.rules'))}</a></li>`);
  const quick = NAV.filter(([p]) => p).map(([p, key]) => `<li><a href="#/${p}">${esc(t(key))}</a></li>`).join('');
  // One centred column on phones, one row on desktop: logo, page links, social links.
  box.innerHTML = `<a class="footer-logo-link" href="./" aria-label="Pole Position Racing"><img src="assets/logo.webp" alt="" width="680" height="340" class="footer-logo"></a>
    <nav aria-label="${esc(t('footer.quick'))}"><ul class="footer-list">${quick}</ul></nav>
    ${social.length ? `<ul class="footer-list footer-social" aria-label="${esc(t('footer.follow'))}">${social.join('')}</ul>` : ''}`;
}


/* ---------- Rendering ---------- */
function resolve() {
  const p = path();
  for (const [re, fn] of ROUTES) {
    const m = re.exec(p);
    if (m) return fn(...m.slice(1).map((x) => (x == null ? x : decodeURIComponent(x))));
  }
  // Unknown address: suggest names close to its last part (e.g. #/kierowca/tazo → Tazo).
  return V.notFound(t('state.notFound'), model, p.split('/').filter(Boolean).at(-1) || '');
}

// Reloading the page keeps the reader where they were: the position is saved when the page is left
// and put back by the first render after a reload of the same address.
const SCROLL_KEY = 'ppr-scroll';
let restoreY = null;
try {
  history.scrollRestoration = 'manual';
  const saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || 'null');
  const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  if (reload && saved?.hash === location.hash && saved.y > 0) restoreY = saved.y;
} catch { /* no storage: start at the top */ }
const saveScroll = () => { try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ hash: location.hash, y: Math.round(scrollY) })); } catch { /* ignore */ } };
addEventListener('pagehide', saveScroll);
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveScroll(); });

// Flags and team logos, fetched and decoded once in the background and kept in memory: a new page then shows
// them at once instead of filling them in one by one after it appears (and after the slide-in animation).
// (FLAG_URL is declared further down, next to warmOffline.)
const TEAM_LOGOS = [
  'alpine.png', 'astonmartin.png', 'audi.png', 'cadillac.png', 'ferrari.png', 'haasf1team.png', 'mclaren.png', 'mercedes.png',
  'racingbulls.png', 'redbullracing.png', 'williams.png',
  'hist/alfaromeo.jpg', 'hist/alphatauri.svg', 'hist/kicksauber.png', 'hist/racingpoint.svg', 'hist/renault.png',
].map((f) => `assets/teams/${f}`);
const warm = new Map();
function warmImages(m) {
  const flags = new Set([...m.drivers.map((d) => d.flag), ...Object.values(TRACK_COUNTRY)].filter(Boolean));
  const urls = [...TEAM_LOGOS, ...[...flags].map((iso) => `${FLAG_URL}${iso}.svg`)].filter((u) => !warm.has(u));
  if (!urls.length) return;
  const load = () => {
    for (const u of urls) {
      const img = new Image();
      img.src = u;
      img.decode().catch(() => {});
      warm.set(u, img);
    }
  };
  // The first page's own images go first; the rest follows as soon as the browser has a moment.
  if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 1500 }); else setTimeout(load, 300);
}

// Logos on the new page that are not ready yet (the phone had dropped them from memory): the page waits for them
// before it slides in, at most a moment, so they do not pop in afterwards.
function logosReady() {
  const late = [...main.querySelectorAll('img.tlogo')].filter((img) => !img.complete).slice(0, 40);
  if (!late.length) return null;
  return Promise.race([Promise.allSettled(late.map((img) => img.decode())), new Promise((r) => setTimeout(r, 300))]);
}

/* From a race card to its race page and back: the track outline itself moves and grows between the two (its own
   view transition, "track-map" in style.css). Only when the outline is on screen on both sides. */
let shownRace = null; // the race page on screen, if any
const raceId = () => /^race\/(\d+)$/.exec(path())?.[1] ?? null;
function mapOnScreen(sel) {
  return [...main.querySelectorAll(sel)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > header.offsetHeight && r.top < innerHeight;
  });
}
const cardMap = (id) => mapOnScreen(`.race-card-map[href="#/race/${id}"] svg.trackmap`);
const pageMap = () => mapOnScreen('.track-hero svg.trackmap');
function liftMap(svg) {
  // The outline's box is often wider or taller than the outline: trim it to the outline's own shape, so both ends
  // of the move have the same proportions, without shifting anything around it.
  const { width: bw, height: bh } = svg.viewBox.baseVal;
  const r = svg.getBoundingClientRect();
  const k = Math.min(r.width / bw, r.height / bh);
  const mx = (r.width - bw * k) / 2, my = (r.height - bh * k) / 2;
  Object.assign(svg.style, { width: `${bw * k}px`, height: `${bh * k}px`, margin: `${my}px ${mx}px`, viewTransitionName: 'track-map' });
  svg.classList.add('trackmap-lifted'); // the whole line, not halfway through drawing itself
}
function dropMap(svg) {
  svg?.classList.remove('trackmap-lifted');
  for (const k of ['width', 'height', 'margin', 'viewTransitionName']) if (svg) svg.style[k] = '';
}

/* From a driver's name in a list to the driver's page and back: the flag and the name travel along (view transitions
   "driver-name" and "driver-flag" in style.css). Only when both ends are on screen. */
let shownDriver = null; // the driver page on screen, if any
let lastName = null; // the driver link used last
const driverId = (h = location.hash) => { const m = /^#\/driver\/(.+)$/.exec(h); try { return m && decodeURIComponent(m[1]); } catch { return null; } };
document.addEventListener('click', (e) => { lastName = e.target.closest?.('a[href^="#/driver/"]') || null; }, true);
function nameLink(id) {
  const seen = (a) => { const r = a.getBoundingClientRect(); return r.width > 0 && r.top >= header.offsetHeight && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; };
  const same = (a) => driverId(a.getAttribute('href')) === id && a.closest('.who') && seen(a);
  if (lastName && main.contains(lastName) && same(lastName)) return lastName;
  return [...main.querySelectorAll('.who > a[href^="#/driver/"]')].find(same) || null;
}
function liftName(name, pic) {
  if (!name) return;
  name.style.viewTransitionName = 'driver-name';
  if (name.matches('h1')) name.style.justifySelf = 'start'; // as wide as the name, not the column
  if (pic) pic.style.viewTransitionName = 'driver-flag';
}
function dropName(name, pic) {
  for (const el of [name, pic]) if (el) { el.style.viewTransitionName = ''; el.style.justifySelf = ''; }
}
const linkEnds = (id) => { const a = nameLink(id); return a ? [a, a.closest('.who').querySelector('.flag')] : null; };
const headEnds = () => { const h = main.querySelector('.driver-head h1'); return h && h.getBoundingClientRect().bottom > header.offsetHeight ? [h, main.querySelector('.driver-head .flag-xl .flag')] : null; };

function render({ animate = false, soft = false, restore = null } = {}) {
  if (!model) return;
  warmImages(model);
  rememberLastTrack();
  buildFooter();
  pending = false;
  const view = resolve();
  const y = scrollY;
  markCurrent(); // highlight the new section right away, not only once the page transition has swapped the content
  const update = () => {
    main.innerHTML = view.html;
    view.init?.(main, { soft });
    V.initTabs(main);
    initTableSort(main);
    initTableFilters(main);
    if (!soft) { initCharts(main); initReveals(main); } // a quiet data refresh does not play them again
    initHeadName(main, header);
    document.title = view.title ? `${view.title} · Pole Position Racing` : 'Pole Position Racing';
    markCurrent();
    if (soft) scrollTo(0, y);
    else if (restoreY != null) { const to = restoreY; restoreY = null; scrollTo(0, to); requestAnimationFrame(() => scrollTo(0, to)); }
    else if (restore != null) scrollTo(0, restore);
    else scrollTo(0, 0);
  };
  const focus = () => { if (!soft) main.querySelector('h1')?.focus({ preventScroll: true }); };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (animate && !reduce && document.startViewTransition) {
    const to = raceId(), from = shownRace;
    const out = to ? cardMap(to) : from ? pageMap() : null;
    let into = null;
    const toD = driverId(), fromD = shownDriver;
    const nameOut = toD && !fromD ? linkEnds(toD) : fromD && !toD ? headEnds() : null;
    let nameIn = null;
    if (nameOut) liftName(...nameOut);
    if (out) liftMap(out);
    const vt = document.startViewTransition(() => {
      update();
      into = out && (to ? pageMap() : cardMap(from));
      if (into) {
        if (to) into.classList.replace('trackmap-draw', 'trackmap-hover'); // it arrives drawn already
        liftMap(into);
      }
      nameIn = nameOut && (toD ? headEnds() : linkEnds(fromD));
      if (nameIn) liftName(...nameIn);
      return logosReady();
    });
    vt.finished.finally(() => { dropMap(into); if (nameIn) dropName(...nameIn); });
    // A newer navigation skips the running transition; that is expected, not an error.
    vt.ready.catch(() => {});
    vt.finished.finally(focus);
  } else {
    update();
    if (animate) focus();
  }
  shownRace = raceId();
  shownDriver = driverId();
}

// The latest race's track, remembered from the previous visit so the loading screen can outline the same circuit.
const LAST_TRACK_KEY = 'ppr-last-track';
function rememberLastTrack() {
  const code = model?.raceList.at(-1)?.track;
  try { if (code && localStorage.getItem(LAST_TRACK_KEY) !== code) localStorage.setItem(LAST_TRACK_KEY, code); } catch { /* storage unavailable */ }
}
function skelTrack() {
  let code = null;
  try { code = localStorage.getItem(LAST_TRACK_KEY); } catch { /* storage unavailable */ }
  const g = TRACK_GEO[code];
  // First visit ever: a generic circuit outline instead.
  const [vb, d, w] = g ? [g.vb, g.d, 24] : ['0 0 500 300', 'M70 220 L120 90 Q130 62 160 70 L250 96 Q275 103 290 84 L330 40 Q350 20 375 34 L440 80 Q462 96 448 120 L400 190 Q388 208 400 224 L418 246 Q428 262 410 266 L110 266 Q62 266 70 220 Z', 14];
  return `<svg class="skel-track" viewBox="${vb}" aria-hidden="true" focusable="false"><path d="${d}" stroke-width="${w}"/></svg>`;
}

// First load with nothing cached: grey placeholder shapes in the layout of the page being opened
// (the home page or a page with tabs and a table), so the content drops into place without jumps.
function showSkeleton() {
  const bar = (cls) => `<span class="skel ${cls}"></span>`;
  const table = (n) => `<div class="skel-card skel-table">${'<div class="skel-row"><span class="skel skel-pos"></span><span class="skel skel-name"></span><span class="skel skel-num"></span></div>'.repeat(n)}</div>`;
  const block = (body) => `<div class="skel-block">${bar('skel-head')}${body}</div>`;
  const home = !path().split('/')[0];
  const body = home
    ? `<div class="skel-card skel-hero"><div class="skel-hero-copy">${bar('skel-logo')}${bar('skel-title')}<div class="skel-btns">${bar('skel-btn').repeat(3)}</div></div>${skelTrack()}</div>
      <div class="skel-counters">${bar('skel-tile').repeat(4)}</div>
      <div class="skel-card skel-fact">${bar('skel-kicker')}${bar('skel-line')}${bar('skel-who')}</div>
      <div class="skel-home">
        <div class="skel-main">${block('<div class="skel-card skel-race"></div>')}<div class="skel-pair">${block(table(10))}${block(table(10))}</div></div>
        <div class="skel-side">${block(table(10))}</div>
      </div>`
    : `${bar('skel-tabs')}${block(table(12))}`;
  main.innerHTML = `<div class="skeleton" aria-busy="true"><p class="sr-only" role="status">${esc(t('state.loading'))}</p>${body}</div>`;
}

// Nothing to show at all: explain what happened and offer a manual retry next to the automatic one.
function showError() {
  main.innerHTML = `<div class="state state-error" role="alert">
    <div class="loader loader-still" aria-hidden="true"></div>
    <p>${esc(t('state.error'))}</p>
    <button type="button" class="btn btn-gold" data-retry>${esc(t('state.retry'))}</button>
  </div>`;
}

// Data is on screen but the latest refresh failed: a thin banner with the saved time and a retry button.
function updateBanner() {
  let bar = document.getElementById('stale-banner');
  // Offline the saved data is shown without any notice; the page refreshes on its own once the connection is back.
  if (!(model && fetchFailed) || !navigator.onLine) { bar?.remove(); return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'stale-banner';
    bar.className = 'stale-banner';
    bar.setAttribute('role', 'status');
    main.before(bar);
  }
  bar.innerHTML = `<span>${esc(t('state.staleBanner', { time: fmt.time(dataTime) }))}</span><button type="button" class="btn" data-retry>${esc(t('state.retry'))}</button>`;
}

let retryTimer = 0;
async function retryNow(btn) {
  if (btn) { btn.disabled = true; btn.textContent = t('state.retrying'); }
  clearTimeout(retryTimer);
  await refresh();
  if (btn?.isConnected) { btn.disabled = false; btn.textContent = t('state.retry'); }
}

/* ---------- Data ---------- */
// First visit: the copy of the sheet kept next to the site (data/league.json, requested in index.html) is shown
// while Google's answer is on its way, unless the sheet itself came first.
let snapshot = null;
async function showSnapshot() {
  const copy = await window.pprSnapshot;
  if (model || !copy?.texts?.raw) return;
  try {
    model = buildModel(copy.texts);
    texts = copy.texts;
    dataTime = copy.t;
    render();
  } catch (err) { console.warn('Data copy unusable:', err); model = null; texts = null; }
}

async function refresh() {
  lastFetch = Date.now();
  try {
    const { entry, model: fresh } = await fetchTexts(cfg.sheetId);
    fetchFailed = false;
    dataTime = entry.t;
    const changed = !texts || JSON.stringify(entry.texts) !== JSON.stringify(texts);
    texts = entry.texts;
    if (changed) {
      const first = !model;
      model = fresh;
      // Never yank the page from under someone who is typing or choosing in a form control.
      const busy = main.contains(document.activeElement) && document.activeElement.matches('input, select, textarea');
      if (busy) pending = true; else render({ soft: !first });
    }
  } catch (err) {
    console.warn('Sheet refresh failed:', err);
    fetchFailed = true;
    await snapshot; // the copy next to the site may still be on its way
    if (!model) { showError(); clearTimeout(retryTimer); retryTimer = setTimeout(refresh, 30_000); }
  }
  updateBanner();
}

/* Offline: the service worker keeps every file the page fetches. Flags come from a CDN one country at a time,
   so fetch the ones the league uses once (in idle time) — then every page shows its flags without internet. */
const FLAG_URL = 'https://cdn.jsdelivr.net/npm/flag-icons@7.5.0/flags/4x3/';
function warmOffline() {
  if (!model || !('caches' in window) || !navigator.onLine) return;
  const key = 'ppr-flags-warm';
  const codes = new Set([...model.drivers.map((d) => d.flag), ...model.tracks.map((tr) => TRACK_COUNTRY[tr.code])].filter(Boolean));
  const sig = [...codes].sort().join(',');
  try { if (localStorage.getItem(key) === sig) return; } catch { /* storage unavailable */ }
  // Straight into the service worker's CDN cache (works on the first visit, before the worker controls the page).
  const run = () => caches.open('ppr-cdn')
    // no-cors, the same way the flag stylesheet loads them, so the saved copy matches what pages ask for.
    .then((c) => Promise.allSettled([...codes].map((code) => {
      const url = `${FLAG_URL}${code}.svg`;
      return fetch(url, { mode: 'no-cors' }).then((res) => c.put(url, res));
    })))
    .then(() => { try { localStorage.setItem(key, sig); } catch { /* storage unavailable */ } });
  ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(run);
}

/* Touch screens: pulling the page down while it is at the very top reloads the league data
   (the browser's own pull-to-refresh is switched off in style.css so the two never fire together). */
// Scrolls to the top on a soft ease-in-out curve; longer pages take a little longer, but never more than 0.7 s.
let glide = 0;
function glideToTop() {
  cancelAnimationFrame(glide);
  const from = scrollY;
  if (!from) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { scrollTo(0, 0); return; }
  const dur = Math.min(700, 300 + from / 8);
  const t0 = performance.now();
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    scrollTo({ top: from * (1 - ease(k)), behavior: 'instant' });
    if (k < 1) glide = requestAnimationFrame(step);
  };
  glide = requestAnimationFrame(step);
  // A finger on the screen takes over.
  addEventListener('touchstart', () => cancelAnimationFrame(glide), { once: true, passive: true });
}

function inScrollBox(el) {
  for (let n = el instanceof Element ? el : null; n && n !== document.body; n = n.parentElement) {
    if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return true;
  }
  return false;
}

// While pulling, a round refresh indicator slides down under the top bar and its gold arc fills up; once the pull
// is long enough and the finger lets go it spins (and the logo pulses with a gold glow) while the data loads,
// then both settle: the indicator slides away and the logo gives a little bounce.
function initPullToRefresh() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const logo = document.querySelector('.site-logo');
  const LIMIT = 150, READY = 110;
  // The data may hang on a bad connection: the circle gives up after this long (the request itself goes on).
  const MAX_WAIT = 8000;
  let startY = null, startX = 0, pull = 0, busy = false, target = null;
  const spin = document.createElement('div');
  spin.className = 'ptr-spin';
  spin.setAttribute('aria-hidden', 'true');
  spin.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" pathLength="100"/></svg>';
  document.body.append(spin);
  const show = (p) => {
    spin.style.setProperty('--pull', p.toFixed(3));
    spin.classList.toggle('on', p > 0);
    spin.classList.toggle('ready', p * LIMIT >= READY);
  };
  const stop = () => { pull = 0; spin.classList.remove('busy'); show(0); };
  // The gesture is over without a refresh: a second finger, a call or notification, the app going to the background.
  const cancel = () => { startY = null; if (!busy) stop(); };
  // Listened for on the touched element itself: when a background refresh redraws the page under the finger, the
  // element leaves the page and its touch events no longer reach the window.
  const follow = (el) => {
    target?.removeEventListener('touchend', release);
    target?.removeEventListener('touchcancel', cancel);
    target = el;
    target?.addEventListener('touchend', release);
    target?.addEventListener('touchcancel', cancel);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  addEventListener('touchstart', (e) => {
    cancel();
    // Not while a pop-up is open, nor when the finger starts in a box that scrolls on its own (e.g. the season list).
    const blocked = busy || e.touches.length > 1 || document.querySelector(':popover-open, dialog[open], .season-pick.open')
      || inScrollBox(e.target);
    startY = !blocked && scrollY <= 0 ? e.touches[0].clientY : null;
    startX = e.touches[0].clientX;
    if (startY !== null) follow(e.target);
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (startY === null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0 || scrollY > 0) { stop(); return; }
    // A sideways swipe (e.g. scrolling a wide table) is not a pull: let it go.
    if (!pull && Math.abs(e.touches[0].clientX - startX) > dy) { startY = null; return; }
    // Older iOS ignores overscroll-behavior: keep the page itself still while pulling.
    if (e.cancelable) e.preventDefault();
    pull = LIMIT * (1 - Math.exp(-dy / 200)); // eases out towards LIMIT, like the system gesture
    show(pull / LIMIT);
  }, { passive: false });
  async function release() {
    if (startY === null) return;
    startY = null;
    if (pull < READY) { stop(); return; }
    busy = true;
    logo.classList.add('ptr-busy');
    spin.classList.add('busy');
    show(1);
    // Glow only briefly: done as soon as the data is in (a short minimum so it still reads as "refreshed").
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      await Promise.all([Promise.race([refresh(), wait(MAX_WAIT)]), wait(250)]);
      // Like a fresh visit: the home page draws a new fact even when the data has not changed.
      if (model && !path().split('/')[0]) { V.newFact(); render({ soft: true }); }
    } finally { // whatever happens, the circle goes away
      busy = false;
      logo.classList.remove('ptr-busy');
      stop();
      logo.classList.add('hop'); // a little bounce: done
    }
  }
}

async function loadConfig() {
  try {
    const res = await fetch('config.json', { cache: 'no-store' });
    if (res.ok) cfg = { ...DEFAULT_CFG, ...(await res.json()) };
  } catch { /* use defaults */ }
}

/* ---------- Boot ---------- */
async function boot() {
  document.documentElement.lang = lang;
  initTooltip();
  initStickyHeads();
  // Phones: the dock slides away while scrolling down and comes back on any scroll up (or near the top).
  let lastY = scrollY;
  const dockEl = document.querySelector('.dock');
  addEventListener('scroll', () => {
    const y = scrollY, dy = y - lastY;
    if (Math.abs(dy) >= 6) {
      document.body.classList.toggle('dock-off', dy > 0 && y > 80);
      // The "more" sheet goes away with the dock.
      if (document.body.classList.contains('dock-off')) document.querySelector('.dock-more:popover-open')?.hidePopover();
      lastY = y;
    }
    // Near the bottom the hidden dock rises with the page, pixel for pixel, into the room the page leaves for it
    // (no sudden pop-in at the end of a swipe); the top bar stays away.
    const rest = Math.max(0, document.documentElement.scrollHeight - (y + innerHeight));
    const room = dockEl.offsetHeight + (parseFloat(getComputedStyle(dockEl).bottom) || 0) + 4; // fully out of sight
    const follow = document.body.classList.contains('dock-off') && rest < room && matchMedia('(width < 760px)').matches;
    dockEl.classList.toggle('dock-follow', follow);
    dockEl.style.translate = follow ? `0 ${Math.round(rest)}px` : '';
  }, { passive: true });
  // Phones: the logo in the middle of the top bar takes you to the top of the current page (home is in the dock).
  const logo = document.querySelector('.site-logo');
  logo.addEventListener('click', (e) => {
    // On wider screens only the page's name beside the logo does that; the logo itself opens the home page.
    if (!matchMedia('(width < 760px)').matches && !e.target.closest('.head-name')) return;
    e.preventDefault();
    logo.classList.remove('hop');
    void logo.offsetWidth; // restart the little bounce on repeated taps
    logo.classList.add('hop');
    glideToTop();
    main.querySelector('h1')?.focus({ preventScroll: true });
  });
  logo.addEventListener('animationend', () => logo.classList.remove('hop'));
  // Track and race pages: once the map has drawn itself on opening, hovering it draws it again (see style.css).
  document.addEventListener('animationend', (e) => {
    if (e.target.matches?.('.track-hero .trackmap-draw .trk-line')) e.target.closest('svg').classList.replace('trackmap-draw', 'trackmap-hover');
  });
  showSkeleton();
  // Offline copy and "add to home screen" (see sw.js); a failure here only means no offline mode.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  await loadConfig();
  buildNav();
  initSearch(header.querySelector('.search-button'), () => model);
  initDriverPreview(() => model);

  new ResizeObserver(() => layoutNav()).observe(header);
  new ResizeObserver(() => layoutNav(true)).observe(menu);

  menu.addEventListener('click', (e) => {
    if (e.target.closest('a') && menu.matches('[popover]:popover-open')) menu.hidePopover();
  });
  // The language switch also follows a sliding finger (see slideSelect): the pill moves to the language under it.
  const langBox = header.querySelector('.lang');
  slideSelect(langBox, () => [...langBox.querySelectorAll('button[data-lang]')], (el) => {
    if (el) langBox.dataset.drag = el.dataset.lang; else delete langBox.dataset.drag;
  });
  header.querySelector('.lang').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lang]');
    if (!b || b.dataset.lang === lang) return;
    setLang(b.dataset.lang);
    buildNav();
    render({ soft: true });
    updateBanner();
    if (!model && fetchFailed) showError();
  });
  // Count in-site steps in history.state so the back arrow on detail pages never leaves the site.
  // Each entry also gets a key, so going back or forward returns to where that page was scrolled.
  const newKey = () => Math.random().toString(36).slice(2, 10);
  if (typeof history.state?.depth !== 'number' || !history.state.key) history.replaceState({ depth: history.state?.depth ?? 0, key: newKey() }, '');
  let depth = history.state.depth;
  let key = history.state.key;
  const scrolls = new Map(); // entry key → scroll position when it was left
  let appBack = false; // the page's own back arrow (vs. the browser's back, e.g. a swipe from the screen edge)
  const touch = matchMedia('(pointer: coarse)').matches;
  cleanHome();
  const onNav = () => {
    cleanHome();
    scrolls.set(key, scrollY); // still the page being left: its content is replaced below
    const before = depth;
    const traversal = typeof history.state?.depth === 'number' && !!history.state.key; // back/forward
    if (traversal) ({ depth, key } = history.state);
    else { key = newKey(); history.replaceState({ depth: ++depth, key }, ''); }
    // Which way the page slides in (see "View transitions" in style.css).
    // Dock taps: sections side by side, so the page moves sideways the same way as the gold pill.
    document.documentElement.dataset.nav = dockDir && !traversal ? dockDir : depth < before ? 'back' : 'forward';
    dockDir = null;
    if (!path().split('/')[0]) V.newFact(); // back on the home page: draw a new fact
    // On touch screens a back/forward that is not our own arrow is usually the edge swipe: the browser has already
    // slid the previous page in, so a second slide would make it jump. Show it straight away, where it was left.
    const swipe = traversal && touch && !appBack;
    appBack = false;
    render({ animate: !swipe, restore: traversal ? scrolls.get(key) ?? null : null });
  };
  addEventListener('hashchange', onNav);
  // Links to the home page ("./") stay in the page: a new history entry with no hash, then the usual render.
  document.addEventListener('click', (e) => {
    const home = e.target.closest('a[href="./"]');
    if (!home || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (!location.hash) return; // already home
    history.pushState(null, '', location.pathname + location.search); // onNav gives it its depth and key
    onNav();
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-retry]');
    if (b) retryNow(b);
    if (e.target.closest('[data-open-search]')) openSearch();
    // Phones: show or hide the extra columns of one table.
    const cols = e.target.closest('[data-table-cols]');
    if (cols) {
      const on = cols.getAttribute('aria-pressed') !== 'true';
      cols.setAttribute('aria-pressed', on);
      cols.querySelector('[data-more]').hidden = on;
      cols.querySelector('[data-less]').hidden = !on;
      document.getElementById(cols.dataset.tableCols)?.closest('.table-wrap').classList.toggle('cols-all', on);
    }
    if (e.target.closest('[data-back]') && depth > 0) { e.preventDefault(); appBack = true; history.back(); }
    // Calendar race cards: a click anywhere outside a link opens the race (driver/team links keep their own target).
    const card = e.target.closest('[data-card-href]');
    if (card && !e.target.closest('a, button') && !getSelection().toString()) location.hash = card.dataset.cardHref;
  });

  // Race pages: a sideways swipe or the arrows at the bottom go to the next or previous race, from its own side.
  // A swipe takes the current race's place in the history, so the back arrow still leads to where you came from.
  onSwipe(main, (dir) => {
    const a = main.querySelector(`.race-nav a[rel="${dir > 0 ? 'next' : 'prev'}"]`);
    if (!a || document.querySelector(':popover-open, dialog[open]')) return;
    history.replaceState(history.state, '', a.getAttribute('href'));
    scrolls.delete(key);
    document.documentElement.dataset.nav = dir > 0 ? 'tab-right' : 'tab-left';
    render({ animate: true });
  });
  main.addEventListener('click', (e) => {
    const a = e.target.closest('.race-nav a');
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) dockDir = a.rel === 'next' ? 'tab-right' : 'tab-left';
  });

  const cached = readCache();
  if (cached) {
    try {
      texts = cached.texts;
      dataTime = cached.t;
      model = buildModel(texts);
      render();
    } catch (err) { console.warn('Cached data unusable:', err); model = null; texts = null; }
  }
  if (!model) snapshot = showSnapshot();
  await refresh();
  warmOffline();
  initPullToRefresh();
  addEventListener('online', () => refresh());
  addEventListener('offline', updateBanner);

  const every = Math.max(1, cfg.refreshMinutes || 5) * 60_000;
  setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, every);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastFetch > 60_000) refresh();
  });
  // Apply data that arrived while a form control had focus once the user moves on.
  main.addEventListener('focusout', () => { if (pending) setTimeout(() => { if (pending && !main.contains(document.activeElement)) render({ soft: true }); }, 0); });
}

boot();
