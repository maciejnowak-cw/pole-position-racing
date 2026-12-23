// Loading screen: grey shapes laid out like the page being opened, so its content drops into place without jumps.
// Sizes are [wide screen, phone] in pixels, measured on the finished pages.
import { TRACK_GEO } from './track-geo.js';

const bar = (cls) => `<span class="skel ${cls}"></span>`;
const table = (n) => `<div class="skel-card skel-table">${'<div class="skel-row"><span class="skel skel-pos"></span><span class="skel skel-name"></span><span class="skel skel-num"></span></div>'.repeat(n)}</div>`;
const block = (body) => `<div class="skel-block">${bar('skel-head')}${body}</div>`;

/** The outline of a circuit; a generic one when there is no (known) code. */
function outline(code) {
  const g = Object.hasOwn(TRACK_GEO, code || '') ? TRACK_GEO[code] : null;
  const [vb, d, w] = g ? [g.vb, g.d, 24] : ['0 0 500 300', 'M70 220 L120 90 Q130 62 160 70 L250 96 Q275 103 290 84 L330 40 Q350 20 375 34 L440 80 Q462 96 448 120 L400 190 Q388 208 400 224 L418 246 Q428 262 410 266 L110 266 Q62 266 70 220 Z', 14];
  return `<svg class="skel-track" viewBox="${vb}" aria-hidden="true" focusable="false"><path d="${d}" stroke-width="${w}"/></svg>`;
}

const size = ([h, hp = h], [g, gp = g]) => `--h:${h}px;--hp:${hp}px;--g:${g}px;--gp:${gp}px`;
/** One full-width part of the page: its height and the gap above it. */
const part = (cls, h, gap, body = '') => `<div class="${cls}" style="${size(h, gap)}">${body}</div>`;
/** `n` equal cards, `cols` in a row; `h` is the height of one card. On phones `rail` puts them in one sideways row. */
const cards = (n, [cols, colsP], h, gap, { rail = false, cls = '' } = {}) =>
  `<div class="skel-cards ${rail ? 'skel-rail' : ''} ${cls}" style="${size(h, gap)};--cols:${cols};--colsp:${colsP}">${'<span class="skel-card"></span>'.repeat(n)}</div>`;
const title = (gap) => part('skel skel-h', [27, 22], gap);
const rows = (gap, n = 10) => part('skel-auto', [0], gap, table(n));
const back = () => part('skel skel-back', [40], [0]);
const podium = (gap) => `<div class="skel-podium" style="${size([244, 198], gap)}">${'<span class="skel-card"></span>'.repeat(3)}</div>`;
const profileHead = (h, pic) => part('skel-profile', h, [12], `${bar(pic)}<div>${bar('skel-kicker')}${bar('skel-title')}${bar('skel-who')}<p>${bar('skel-chip').repeat(4)}</p></div>`);

const PAGES = {
  home: (_, last) => `<div class="skel-card skel-hero"><div class="skel-hero-copy">${bar('skel-logo')}${bar('skel-title')}<div class="skel-btns">${bar('skel-btn').repeat(3)}</div></div>${outline(last)}</div>
    <div class="skel-card skel-ticker"></div>
    <div class="skel-counters">${bar('skel-tile').repeat(4)}</div>
    <div class="skel-card skel-fact">${bar('skel-kicker')}${bar('skel-line')}${bar('skel-who')}</div>
    <div class="skel-home">
      <div class="skel-main">${block('<div class="skel-card skel-race"></div>')}<div class="skel-pair">${block(table(10))}${block(table(10))}</div></div>
      <div class="skel-side">${block(table(10))}</div>
    </div>`,
  season: () => `${part('skel skel-pick', [48], [0])}${cards(2, [2, 1], [125, 114], [20])}${part('skel skel-tabbar', [44, 39], [25, 24])}${rows([19, 20], 12)}`,
  goat: () => `${podium([0])}${rows([28, 20], 12)}`,
  teams: () => cards(11, [3, 1], [295, 145], [0], { cls: 'skel-teams' }),
  tracks: () => cards(12, [3, 1], [474, 184], [0], { cls: 'skel-tracks' }),
  driver: () => `${back()}${profileHead([180, 148], 'skel-flag')}${cards(8, [4, 2.4], [74, 57], [24], { rail: true, cls: 'skel-tiles' })}${title([44, 28])}${cards(6, [6, 2.4], [119, 125], [14], { rail: true })}${title([44, 28])}${cards(2, [2, 1], [333, 325], [14])}`,
  team: () => `${back()}${profileHead([158, 123], 'skel-crest')}${cards(10, [5, 2.4], [87, 82], [24], { rail: true, cls: 'skel-tiles' })}${title([44, 28])}${cards(6, [6, 2.4], [119, 125], [14], { rail: true })}${title([44, 28])}${cards(1, [1, 1], [278, 248], [14])}`,
  track: (code) => `${back()}${part('skel-trackhead', [256, 485], [12], `<div>${bar('skel-kicker')}${bar('skel-title')}${bar('skel-line')}</div>${outline(code)}`)}${cards(6, [3, 2.4], [103, 106], [24], { rail: true, cls: 'skel-tiles' })}${title([44, 28])}${rows([14])}`,
  race: () => `${back()}${part('skel-trackhead', [251, 349], [12], `<div>${bar('skel-kicker')}${bar('skel-title')}${bar('skel-line')}</div>${outline()}`)}${cards(3, [1, 1], [50], [24], { cls: 'skel-tiles' })}${cards(4, [4, 2], [103, 84], [16], { cls: 'skel-tiles' })}${title([44, 28])}${rows([14], 12)}`,
  fame: () => `${title([0])}${cards(3, [3, 1], [240, 85], [14])}${title([100, 188])}${cards(3, [3, 1], [244, 94], [14])}${title([100, 128])}${cards(6, [3, 1], [180, 120], [14])}`,
  stats: () => `${title([0])}${cards(4, [4, 2], [192, 174], [14])}${title([76, 48])}${cards(2, [2, 1], [408], [14])}${title([44, 28])}${rows([14])}`,
};
const PAGE_OF = {
  '': 'home', standings: 'season', season: 'season', calendar: 'season', goat: 'goat', drivers: 'goat', compare: 'goat', teams: 'teams', tracks: 'tracks',
  driver: 'driver', team: 'team', track: 'track', race: 'race', 'hall-of-fame': 'fame', seasons: 'fame', stats: 'stats',
};

/** The loading screen of the page at `path` ("driver/Tazo"); `last` is the latest race's track, if remembered. */
export function skeletonHtml(path, last = null) {
  const [page, arg = ''] = path.split('/');
  const make = Object.hasOwn(PAGE_OF, page) ? PAGES[PAGE_OF[page]] : PAGES.goat;
  return make(arg, last);
}
