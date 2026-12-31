// Service worker: lets the site be installed as an app and open without internet.
// The page itself: network first (a fresh publish shows up at once), the saved copy when offline.
// Scripts and styles of this version (?v=VERSION): saved copy first, their contents never change under that address.
// Own images (logos): saved copy first, so they never wait for the network; every publish saves them anew.
// Own fonts and flags: saved copy first, kept from one publish to the next (they never change under their address).
// League data from Google Sheets is not touched here; the page keeps its own copy of it.
const VERSION = '202612311158'; // set by scripts/release.py on every publish
const CACHE = `ppr-${VERSION}`;
const SHELL = [
  './', 'index.html', 'config.json', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/countries.js', 'js/data.js', 'js/i18n.js', 'js/live.js', 'js/motion.js', 'js/preview.js', 'js/skeleton.js',
  'js/search.js', 'js/stage.js', 'js/teams.js', 'js/track-geo.js', 'js/ui.js', 'js/views.js',
  'assets/logo.webp', 'assets/logo-full.webp', 'assets/favicon.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png',
  // Team logos (today's and older eras), so every table looks complete offline.
  'assets/teams/alpine.webp', 'assets/teams/astonmartin.webp', 'assets/teams/audi.webp', 'assets/teams/cadillac.webp',
  'assets/teams/ferrari.webp', 'assets/teams/haasf1team.webp', 'assets/teams/mclaren.webp', 'assets/teams/mercedes.webp',
  'assets/teams/racingbulls.webp', 'assets/teams/redbullracing.webp', 'assets/teams/williams.webp',
  'assets/teams/hist/alfaromeo.jpg', 'assets/teams/hist/alphatauri.svg', 'assets/teams/hist/kicksauber.webp',
  'assets/teams/hist/racingpoint.svg', 'assets/teams/hist/renault.webp',
];

// While working on the site locally the files change without a new version.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const versioned = (u) => (/\.(js|css)$/.test(u) ? `${u}?v=${VERSION}` : u);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(versioned(u), { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ppr-') && k !== CACHE && k !== 'ppr-cdn').map((k) => caches.delete(k))))
    // Fonts and flags saved from the outside servers the site used before.
    .then(() => caches.open('ppr-cdn'))
    .then((c) => c.keys().then((reqs) => Promise.all(reqs.filter((r) => !r.url.startsWith(location.origin)).map((r) => c.delete(r)))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && /\/assets\/(flags|fonts)\//.test(url.pathname)) e.respondWith(cacheFirst(req));
  else if (url.origin === location.origin && req.destination === 'image') e.respondWith(cacheFirst(req, CACHE));
  else if (url.origin === location.origin && !LOCAL && url.searchParams.get('v') === VERSION) e.respondWith(cacheFirst(req, CACHE));
  else if (url.origin === location.origin) e.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    // Versioned addresses (style.css?v=…) fall back to the copy saved without the version.
    const hit = await cache.match(req) || await cache.match(req, { ignoreSearch: true })
      || (req.mode === 'navigate' && await cache.match('index.html'));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req, name = 'ppr-cdn') {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}
