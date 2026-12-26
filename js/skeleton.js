// Loading screen: the page being opened with grey bars instead of words, flags and logos.
// It is built from the same classes as the finished pages (views.js), so it takes its layout from the same styles and
// the content drops into place without jumps. Nothing in it can be clicked or focused (see showSkeleton in app.js).
import { TRACK_GEO } from './track-geo.js';

/** A bar in place of a word `w` letter-heights wide; it sits on the line of text like capitals do (the span is that line). */
const word = (w) => `<span><i class="sk" style="--w:${w}"></i></span>`;
const flag = '<span class="flag sk-box"></span>';
const logo = (cls = '') => `<span class="tlogo ${cls} sk-box"></span>`;
const who = (w = 4.5) => `<span class="who">${flag}<a>${word(w)}</a></span>`;
const team = (w = 4) => `<span class="team">${logo()}${word(w)}</span>`;
const tag = '<span class="tag"><span>&nbsp;</span></span>';
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
/** Lengths that differ from row to row, the same ones every time. */
const vary = (i, from, by) => from + ((i * 7) % 5) * by;

/** The room for a circuit's map, left empty: as tall and wide as the drawing that comes there. */
const map = (code) => `<svg class="trackmap" viewBox="${Object.hasOwn(TRACK_GEO, code || '') ? TRACK_GEO[code].vb : '0 0 500 300'}"></svg>`;

const back = '<span class="back-link"><svg class="ico"></svg></span>';
const block = (body, w = 9) => `<section class="block"><header class="block-head"><h2>${word(w)}</h2></header>${body}</section>`;
const tile = (value, sub = '') => `<div class="tile"><dt>${word(6)}</dt><dd><span class="tile-value">${value}</span>${sub && `<span class="tile-sub">${sub}</span>`}</dd></div>`;
const chips = (...w) => w.map((x) => `<span class="chip">${word(x)}</span>`).join('');

/* Tables: a column is [class, heading width, cell]; the classes hide the same columns on phones as in the real ones. */
const POS = ['c-pos num', 2, () => '<span class="pos">&nbsp;</span>'];
const DRIVER = ['c-driver', 4.5, (i) => who(vary(i, 3.5, 0.8))];
const TEAM = ['', 4, (i) => team(vary(i, 3, 0.7))];
const TEAM_OPT = ['c-opt', 4, TEAM[2]];
const PTS = ['c-pts num', 3.5, () => word(1.6)];
const num = (cls = 'c-opt', w = 3.5) => [`num ${cls}`, w, () => word(1)];
const pair = (cls) => [cls, 5, (i) => `<span class="pair">${who(vary(i, 3.5, 0.8))}${team(vary(i + 2, 3, 0.7))}</span>`];
const table = (cols, n, cls = '') => `<div class="table-wrap ${cls}"><table><thead><tr>${cols.map(([c, w]) => `<th class="${c}">${w ? word(w) : `<span class="round-head"><span>${flag}</span>${word(1.8)}</span>`}</th>`).join('')}</tr></thead>
  <tbody>${times(n, (i) => `<tr>${cols.map(([c, , cell]) => `<td class="${c}">${cell(i)}</td>`).join('')}</tr>`)}</tbody></table></div>`;
const records = (n, cls = '') => `<ul class="rec-list ${cls}">${times(n, (i) => `<li class="rec"><span class="rec-label">${word(vary(i, 7, 1.2))}</span><span class="rec-who">${who(vary(i, 4, 0.7))}</span><span class="rec-val">${word(1.8)}</span></li>`)}</ul>`;
const tabs = (n, open, body) => `<div class="tabs"><div class="tablist">${times(n, (i) => `<button type="button" role="tab" aria-selected="${i === open}">${word(vary(i, 4.2, 0.6))}</button>`)}</div><div>${body}</div></div>`;

const raceCard = () => `<article class="race-card race-card-click"><span class="race-card-map">${map()}</span><div class="race-card-body"><p class="kicker">${word(9)}</p><h3><a>${flag}${word(5)}</a></h3>
  <dl class="race-facts">${times(3, (i) => `<div><dt>${word(6)}</dt><dd>${pair('')[2](i)}</dd></div>`)}</dl></div></article>`;
const SEASON_TABS = {
  calendar: () => `<div class="race-grid">${times(4, raceCard)}</div>`,
  drivers: () => table([POS, DRIVER, TEAM, num(), num(), num(), num('c-opt', 1.5), num('c-opt', 1.5), num('c-short c-opt', 2), PTS], 14, 'st-table st-drivers'),
  constructors: () => table([POS, ['c-driver', 4, TEAM[2]], ['c-opt', 3.5, (i) => `<span class="list">${who(vary(i, 3, 0.7))}${who(vary(i + 1, 3, 0.7))}</span>`], num(''), num(''), num('c-opt', 1.5), PTS], 11, 'st-table'),
  results: () => `<div class="matrix">${table([POS, DRIVER, ...Array(5).fill(['c-round', 0, () => '<span class="m">&nbsp;</span>']), PTS], 14)}</div>`,
  summary: () => `<div class="season-sum">${records(4)}${records(4)}</div>`,
};

const goat = () => `<ol class="goat-podium">${[1, 2, 3].map((p) => `<li class="gp-${p}"><span class="gp-rank">${word(0.8)}</span><span class="gp-name">${who(3.5)}</span><span class="gp-pts">${word(2.4)}</span><span class="sub gp-sub">${times(3, () => `<span><b>${word(1)}</b> ${word(5)}</span>`)}</span></li>`).join('')}</ol>
  ${table([POS, DRIVER, num(''), num(), num(), num('c-opt', 1.5), num('c-opt', 1.5), num(), num('c-opt', 2), PTS], 14)}`;

const season = (tab) => {
  const slugs = Object.keys(SEASON_TABS), slug = slugs.includes(tab) ? tab : 'drivers';
  return `<div class="season-pick"><div class="season-step"><span class="ss-arrow"></span><button type="button" class="ss-cur">${word(6)}</button><span class="ss-arrow"></span></div></div>
    <div class="champ-banner champ-banner-live"><div><p class="kicker">${word(4)}</p><p class="champ-name">${who(5)}</p><p class="sub champ-meta">${team()}</p></div>
      <div><p class="kicker">${word(9)}</p><p class="champ-name">${team(3)}</p><p class="lineup"><span class="list">${who(3.5)}${who(4.5)}</span></p></div></div>
    ${tabs(5, slugs.indexOf(slug), SEASON_TABS[slug]())}`;
};

const legends = (pic, cls) => `<ol class="hof-legends">${[1, 2, 3].map((p) => `<li class="legend legend-${p}">${pic}<span class="legend-name">${word(4)}</span><span class="hof-stars">${word(3)}</span><span class="legend-seasons">${tag.repeat(4 - p)}</span></li>`).join('')}</ol>
  <ul class="hof-chips ${cls}">${times(cls ? 4 : 6, (i) => `<li>${cls ? `<a>${logo('tlogo-sm')}${word(vary(i, 3, 0.6))}</a>` : who(vary(i, 3, 0.6))}<span class="hof-stars">${word(1)}</span></li>`)}</ul>`;

const profile = (page, pic, lead, tiles, rest) => `<div class="${page}-page">${back}<header class="page-head ${page}-head"><div class="${page}-id">${pic}<div><p class="kicker">${word(9)}</p><h1>${word(4)}</h1>${lead}<p class="badges">${chips(5, 7, 8)}</p></div></div><span class="goat-no"></span></header>
  ${tiles}${block(records(page === 'team' ? 9 : 8, 'milestones'))}${rest}</div>`;
const chart = '<figure class="chart"><div class="sk-chart"></div></figure>';

const PAGES = {
  // The logo is a picture of ours, so it is there from the start; the rest waits for the data.
  home: () => `<div class="home-top"><aside class="fact"><div class="fact-body"><p class="kicker">${word(7)}</p><p class="fact-title">${word(14)}</p><p class="fact-who">${who(4)}</p></div></aside>
    <section class="hero"><div class="hero-copy"><h1><img src="assets/logo-full.webp" alt="" class="hero-logo" width="1046" height="508"></h1><p class="hero-cta">${times(3, () => `<span class="btn btn-social"><span class="ico-brand"></span>${word(4)}</span>`)}</p></div>
      <div class="hero-track"><div class="map3d">${map()}</div><dl class="counters">${times(4, () => tile(word(1.4)))}</dl></div>
      <div class="hero-rail"><span class="rail-season">${word(5)}</span>${times(5, (i) => `<button type="button">${map()}<span><small>${word(4)}</small>${flag}${word(vary(i, 3.5, 0.5))}</span></button>`)}</div></section>
    <section class="ticker"><span class="tick-label">${flag}${word(3)}</span><div class="tick-view"><div class="tick-run"><ol class="tick-row">${times(12, (i) => `<li class="tick-item"><b>${word(0.7)}</b>${team(0)}${word(vary(i, 3, 0.6))}</li>`)}</ol></div></div></section></div>`,
  season: (_, tab) => season(tab),
  standings: (tab) => season(tab),
  calendar: () => season('calendar'),
  goat,
  teams: () => `<div class="team-grid">${times(11, (i) => `<article class="team-card"><span class="team-card-logo">${logo('tlogo-lg')}</span><span class="team-card-pos">${word(1)}</span><a class="team-card-name">${word(vary(i, 3.5, 0.5))}</a><span class="sub">${word(vary(i, 9, 0.8))}</span>
    <dl class="team-card-stats">${times(3, () => `<div><dt>${word(3.5)}</dt><dd>${word(1.5)}</dd></div>`)}</dl><p class="team-card-legend"><span class="tcl-label">${word(4)}</span>${who(4)}<span class="sub">${word(3)}</span></p></article>`)}</div>`,
  tracks: () => `<div class="track-grid">${times(12, (i) => `<article class="track-card">${map()}<a class="track-card-name">${flag}${word(vary(i, 4, 0.7))}</a><span class="sub">${word(vary(i, 8, 0.7))}</span>
    <dl class="track-card-facts"><div class="tc-fact tc-winner"><dt>${word(8)}</dt><dd class="tc-who">${who(4)}${tag}</dd></div>${times(2, () => `<div class="tc-fact"><dt>${word(7)}</dt><dd class="tc-time">${word(3.5)}${tag}</dd><dd class="tc-who">${who(4)}</dd></div>`)}</dl></article>`)}</div>`,
  driver: () => profile('driver', `<span class="flag-xl">${flag}</span>`, `<p class="lead">${team()}</p>`, `<dl class="tiles tiles-compact tiles-rail">${times(8, (i) => tile(word(1.6), i === 2 || i === 3 ? word(2) : ''))}</dl>`,
    `<div class="grid-2">${block(chart)}${block(chart)}</div>`),
  team: () => profile('team', logo('tlogo-xl'), '', `<dl class="tiles tiles-compact tiles-5 tiles-rail">${times(10, (i) => (i < 7 ? tile(word(1.6)) : tile(who(3.5), word(2))))}</dl>`, block(chart)),
  track: (code) => `${back}<header class="page-head track-head track-page"><div><p class="kicker">${word(20)}</p><h1 class="track-title">${flag}<span>${word(4)}</span></h1>
      <dl class="track-facts">${times(4, () => `<div><dt>${word(3.5)}</dt><dd>${word(1.4)}</dd></div>`)}</dl><div class="track-seasons"><span class="ts-label">${word(4)}</span><span class="ts-list">${times(6, () => `<span class="chip">${word(1.4)}</span>`)}</span></div></div>
      <div class="track-hero">${map(code)}</div></header>
    <dl class="tiles tiles-compact tiles-stack tiles-rail">${times(6, (i) => tile(i < 2 ? word(3.5) : who(3), `${i === 2 ? team() : who(5)}${tag}`))}</dl>
    ${block(table([['c-pos num', 3, () => tag], num('c-opt', 3), pair(''), pair('c-opt'), pair('c-opt')], 8))}`,
  race: () => `${back}<header class="page-head track-head race-head"><div><p class="kicker"><span class="race-chip">${tag}<span class="sub">${word(4)}</span></span><span class="sub">${word(7)}</span></p>
      <div class="race-title"><h1 class="track-title">${flag}<span>${word(4)}</span></h1><p class="lead"><span class="who">${word(5)}</span></p></div></div>
      <div class="track-hero">${map()}</div><div class="tower"><ol style="--n:12">${times(12, (i) => `<li style="--at:${i}"><b>${word(0.7)}</b><span class="team">${logo()}</span><span class="who">${word(vary(i, 3.5, 0.7))}</span><small></small></li>`)}</ol></div></header>
    <dl class="tiles tiles-compact tiles-stack tiles-4">${times(4, () => tile(who(3), team()))}</dl>
    ${block(table([POS, DRIVER, TEAM_OPT, num(), PTS], 12))}`,
  fame: () => `${block(legends(`<span class="legend-flag">${flag}</span>`, ''), 14)}${block(legends(`<span class="legend-logo">${logo('tlogo-xl')}</span>`, 'hof-teams'), 15)}`,
  stats: () => `${block(`<div class="spots">${times(4, () => `<article class="spot"><p class="spot-label">${word(4)}</p><p class="spot-value">${word(1)}</p><p class="spot-who">${who(3.5)}</p><p class="spot-next">${times(2, () => `<span>${flag} ${word(5)}</span>`)}</p></article>`)}</div>`, 10)}
    <div class="grid-2 st-records">${block(records(6))}${block(records(6))}</div>`,
};
const PAGE_OF = {
  '': 'home', standings: 'standings', season: 'season', calendar: 'calendar', goat: 'goat', drivers: 'goat', compare: 'goat', teams: 'teams', tracks: 'tracks',
  driver: 'driver', team: 'team', track: 'track', race: 'race', 'hall-of-fame': 'fame', seasons: 'fame', stats: 'stats',
};

/** The loading screen of the page at `path` ("driver/Tazo"). */
export function skeletonHtml(path) {
  const [page, arg = '', tab = ''] = path.split('/');
  const make = Object.hasOwn(PAGE_OF, page) ? PAGES[PAGE_OF[page]] : PAGES.goat;
  return make(arg, tab);
}
