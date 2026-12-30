// The 3D circuit behind the big page headings: a canvas with the track seen from a slowly swaying camera.
// With a race on it, the cars start from the grid and finish in the real order. Only the grid and the finishing
// order are real data; what happens in between is made up (the page says so).
import { TRACK_GEO } from './track-geo.js';
import { calm } from './motion.js';

const N = 420; // points along the lap
const LAPS = 3, RACE_MS = 40000, REST_MS = 7000, GRID_MS = 1600; // the cars wait on the grid while the camera settles
const GOLD = '242 193 78';
const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

const grounds = new Map();
/** The lap as points on the ground: from the start line, in racing direction, long side across, farthest point at 1. */
function ground(code) {
  if (grounds.has(code)) return grounds.get(code);
  const g = TRACK_GEO[code];
  if (!g) return null;
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', g.d);
  const len = path.getTotalLength();
  let p = Array.from({ length: N }, (_, i) => { const q = path.getPointAtLength((len * i) / N); return [q.x, q.y]; });
  const [sx, sy, ang] = g.start;
  let first = 0, best = Infinity;
  p.forEach(([x, y], i) => { const d = (x - sx) ** 2 + (y - sy) ** 2; if (d < best) { best = d; first = i; } });
  p = [...p.slice(first), ...p.slice(0, first)];
  const a = (ang * Math.PI) / 180;
  if ((p[3][0] - p[0][0]) * Math.cos(a) + (p[3][1] - p[0][1]) * Math.sin(a) < 0) p = [p[0], ...p.slice(1).reverse()];
  const mx = p.reduce((s, q) => s + q[0], 0) / N, my = p.reduce((s, q) => s + q[1], 0) / N;
  let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of p) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
  const turn = -0.5 * Math.atan2(2 * xy, xx - yy), c = Math.cos(turn), s = Math.sin(turn);
  p = p.map(([x, y]) => [(x - mx) * c - (y - my) * s, (x - mx) * s + (y - my) * c]);
  const mid = (k) => (Math.max(...p.map((q) => q[k])) + Math.min(...p.map((q) => q[k]))) / 2;
  const cx = mid(0), cy = mid(1);
  p = p.map(([x, y]) => [x - cx, y - cy]);
  const r = Math.max(...p.map(([x, y]) => Math.hypot(x, y)));
  p = p.map(([x, y]) => [x / r, y / r]);
  const out = { p, deep: Math.max(...p.map((q) => Math.abs(q[1]))) };
  grounds.set(code, out);
  return out;
}

/** Steady pseudo-random number 0–1 from a text, so a replay looks the same every time. */
function seeded(text) { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; }

const sprites = new Map();
function glow(color) {
  if (!sprites.has(color)) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#fff'); g.addColorStop(0.16, color); g.addColorStop(1, 'transparent');
    x.fillStyle = g; x.globalAlpha = 0.9; x.fillRect(0, 0, 64, 64);
    sprites.set(color, c);
  }
  return sprites.get(color);
}

/**
 * canvas: fills its box. area(w, h) → { x, y, w, h }: where in it the circuit goes.
 * cars: [{ name, color, grid, rank, dnf }] for a race, or [] / one car for a quiet lap ("ambient").
 * onTick({ phase, order }) a few times a second; onEnd() when the replay has rested on the result.
 */
export function createStage(canvas, { code, cars = [], area, ambient = false, onTick, onEnd }) {
  const ctx = canvas.getContext('2d');
  let track = ground(code), field = [], W = 0, H = 0, dpr = 1, seen = true, picked = null;
  let clock = 0, last = 0, sent = 0, born = performance.now(), ended = false, px = 0, py = 0, tx = 0, ty = 0, raf = 0;

  const load = (list) => {
    field = list.map((c, i) => ({ ...c, seed: seeded(c.name), rank: c.rank || i + 1, grid: c.grid || list.length }));
    clock = calm() && !ambient ? GRID_MS + RACE_MS + 10 : 0;
    ended = false; sent = 0; born = performance.now();
  };
  load(cars);

  /** How far each car has gone (in laps) at race moment u (0 the start, 1 the winner's flag). */
  const gone = (car, u) => {
    if (ambient) return clock / 9000 + car.seed;
    const run = u < 0.07 ? 0.02 * (u / 0.07) ** 2 : 0.02 + ((u - 0.07) / 0.93) * 0.98;
    const lead = LAPS * Math.min(1, run) + (u > 1 ? 0.35 * (1 - Math.exp(-(u - 1) * 9)) : 0);
    const from = 0.006 + (car.grid - 1) * 0.011, to = (car.rank - 1) * 0.017;
    const k = smooth((u - 0.04 - car.seed * 0.5) / 0.4);
    const wobble = Math.sin(u * 30 + car.seed * 40) * 0.004 * smooth(u * 8) * (1 - smooth((u - 0.8) * 5));
    const out = car.dnf ? 0.35 + car.seed * 0.5 : 9;
    const at = lead - (from + (to - from) * k) + wobble;
    return u > out ? Math.min(at, gone(car, out) + 0.05) : at;
  };

  function frame(now) {
    raf = 0;
    if (!canvas.isConnected) { leave(); return; }
    const dt = Math.min(50, now - (last || now)); last = now;
    if (!calm()) clock += dt;
    draw(now);
    if (seen && !calm() && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };

  function draw(now) {
    if (!W || !track) return;
    px += (tx - px) * 0.04; py += (ty - py) * 0.04;
    const intro = calm() ? 1 : smooth((now - born) / 1600);
    const box = area(W, H), D = 3;
    let yaw = Math.sin(clock / 9000) * 0.3 + px * 0.22, pitch = 0.82 + py * 0.1;
    let S = Math.min(box.w / 2.4, box.h / (2.1 * (track.deep * Math.sin(pitch) + 0.12)));
    let cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    yaw += (1 - intro) * 0.9; pitch += (1 - intro) * 0.5; S *= 0.8 + 0.2 * intro;
    const ca = Math.cos(yaw), sa = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const at = (x, z, h) => {
      const x1 = x * ca - z * sa, z1 = x * sa + z * ca, k = (S * D) / Math.max(0.4, D - z1 * cp - h * sp);
      return [cx + x1 * k, cy - (h * cp - z1 * sp) * k, k / S];
    };
    // In perspective the near half of a circuit takes more room than the far one, so centre what is seen, not the ground.
    let top = Infinity, bottom = -Infinity;
    for (let i = 0; i < N; i += 4) { const y = at(track.p[i][0], track.p[i][1], 0.1 * intro)[1]; top = Math.min(top, y); bottom = Math.max(bottom, y); }
    cy += cy - (top + bottom) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);

    // The floor: a grid that fades out towards the edges.
    ctx.strokeStyle = `rgb(${GOLD} / 0.13)`; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = -9; i <= 9; i++) {
      const o = i * 0.22; let q = at(o, -2, 0); ctx.moveTo(q[0], q[1]); q = at(o, 1.9, 0); ctx.lineTo(q[0], q[1]);
      q = at(-2, o, 0); ctx.moveTo(q[0], q[1]); q = at(2, o, 0); ctx.lineTo(q[0], q[1]);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createRadialGradient(cx, cy, S * 0.2, cx, cy, S * 1.7);
    fade.addColorStop(0, '#000'); fade.addColorStop(1, 'transparent');
    ctx.fillStyle = fade; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';

    const T = track.p, up = 0.1 * intro, lap = (h) => {
      ctx.beginPath();
      for (let i = 0; i < N; i += 2) { const q = at(T[i][0], T[i][1], h); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
      ctx.closePath();
    };
    ctx.lineJoin = ctx.lineCap = 'round';
    const road = Math.max(5, S * 0.034);
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) { lap((up * k) / 6); ctx.strokeStyle = `rgb(${GOLD} / ${0.05 + k * 0.02})`; ctx.lineWidth = 1.2; ctx.stroke(); } // the glowing wall under the road
    lap(up);
    ctx.strokeStyle = `rgb(${GOLD} / 0.05)`; ctx.lineWidth = road * 5; ctx.stroke();
    ctx.strokeStyle = `rgb(${GOLD} / 0.09)`; ctx.lineWidth = road * 2.4; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgb(${GOLD})`; ctx.lineWidth = road + 3; ctx.stroke();
    ctx.strokeStyle = '#1a1814'; ctx.lineWidth = road; ctx.stroke();
    // Start line
    const [ax, az] = T[0], [bx, bz] = T[2], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l;
    const half = 0.035;
    const s1 = at(ax + nx * half, az + nz * half, up), s2 = at(ax - nx * half, az - nz * half, up);
    ctx.beginPath(); ctx.moveTo(s1[0], s1[1]); ctx.lineTo(s2[0], s2[1]); ctx.lineCap = 'butt'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke(); ctx.lineCap = 'round';

    // Cars: a trail of light in the team's colour behind a bright point.
    const u = (clock - GRID_MS) / RACE_MS, go = Math.max(0, u);
    const state = field.map((car) => ({ car, d: gone(car, go), off: !ambient && car.dnf && go > 0.35 + car.seed * 0.5 }));
    const on = (d, side) => {
      const f = (((d % 1) + 1) % 1) * N, i = Math.floor(f), k = f - i, A = T[i % N], B = T[(i + 1) % N];
      const dx = B[0] - A[0], dz = B[1] - A[1], m = Math.hypot(dx, dz) || 1;
      return at(A[0] + dx * k - (dz / m) * side, A[1] + dz * k + (dx / m) * side, up);
    };
    ctx.globalCompositeOperation = 'lighter';
    const size = Math.max(1, S / 330), speed = ambient ? 1 : smooth(go * 12) * (go > 1 ? Math.max(0.25, 1 - (go - 1) * 8) : 1);
    for (const { car, d, off } of state) {
      const side = (car.seed - 0.5) * 0.02, dim = off ? 0.25 : picked && picked !== car.name ? 0.35 : 1;
      let q = on(d, side);
      if (!off) for (let k = 1; k <= 14; k++) {
        const r = on(d - (k * 0.0052 * speed), side);
        ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(r[0], r[1]);
        ctx.strokeStyle = car.color; ctx.globalAlpha = dim * 0.8 * (1 - k / 15); ctx.lineWidth = Math.max(1, (5 - k * 0.28) * size); ctx.stroke();
        q = r;
      }
      q = on(d, side);
      const w = 30 * size * q[2] * (picked === car.name ? 1.5 : 1);
      ctx.globalAlpha = dim; ctx.drawImage(glow(car.color), q[0] - w / 2, q[1] - w / 2, w, w);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (ambient) return;

    const order = [...state].sort((a, b) => a.off - b.off || (u >= 1 || u <= 0 ? 0 : b.d - a.d) || (u >= 1 ? a.car.rank - b.car.rank : a.car.grid - b.car.grid));
    const tag = state.find((x) => x.car.name === picked) || order[0];
    if (tag && u > 0.01) {
      const z = Math.min(2, size), q = on(tag.d, 0), y = q[1] - 46 * z, h = 12 * z, cut = 7 * z; // bigger with the circuit on a large monitor
      ctx.font = `700 ${14 * z}px 'Barlow Condensed', sans-serif`;
      const w = ctx.measureText(tag.car.name).width + 22 * z, x = Math.min(Math.min(W, box.x + box.w + 24) - w - 8, Math.max(8, q[0] + 8));
      ctx.strokeStyle = 'rgb(255 255 255 / 0.7)'; ctx.lineWidth = z; ctx.beginPath(); ctx.moveTo(q[0], q[1] - 5 * z); ctx.lineTo(q[0], y); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x + cut, y - h); ctx.lineTo(x + w, y - h); ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x, y + h); ctx.fill();
      ctx.fillStyle = tag.car.color; ctx.beginPath(); ctx.moveTo(x + cut, y - h); ctx.lineTo(x + 12 * z, y - h); ctx.lineTo(x + 5 * z, y + h); ctx.lineTo(x, y + h); ctx.fill();
      ctx.fillStyle = '#100e0a'; ctx.textBaseline = 'middle'; ctx.fillText(tag.car.name, x + 14 * z, y + z);
    }
    if (now - sent > 180 || calm()) {
      sent = now;
      const phase = u < 0 ? 'grid' : u < 1 ? 'race' : 'finish';
      onTick?.({ phase, order: order.map((x) => ({ ...x.car, out: x.off })) });
    }
    if (!ended && clock > GRID_MS + RACE_MS + REST_MS) { ended = true; onEnd?.(); }
  }

  const look = (e) => { if (e.pointerType === 'mouse') { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; } };
  addEventListener('pointermove', look, { passive: true });
  const ro = new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect();
    W = canvas.clientWidth || r.width; H = canvas.clientHeight || r.height; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    draw(performance.now()); wake();
  });
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { if (!canvas.isConnected) { leave(); return; } seen = e.isIntersecting; if (seen) wake(); }); // also told when the canvas leaves the page
  io.observe(canvas);
  const back = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', back);
  // The page was left: nothing may hold on to this circuit any more.
  function leave() {
    ro.disconnect(); io.disconnect();
    removeEventListener('pointermove', look);
    document.removeEventListener('visibilitychange', back);
  }
  return {
    set(next, list) { track = ground(next); load(list); wake(); },
    pick(name) { picked = name; wake(); },
  };
}
