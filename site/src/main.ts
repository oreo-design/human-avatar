import { thumbHashToDataURL } from 'thumbhash';
import { avatars, collections, getAvatar, pickAvatar, avatarUrl, type Avatar } from 'human-avatar';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { track } from './analytics';
import { smoothCorners } from './squircle';

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const local = (a: Avatar, size: number, format: 'webp' | 'avif' = 'webp') => avatarUrl(a, { size, format, baseUrl: '/' });

type Transition = { finished: Promise<void>; ready: Promise<void>; updateCallbackDone: Promise<void> };
let transitioning = 0;
/** Runs `update` inside a same-document view transition when supported; resolves when the visuals settle. */
const withTransition = (update: () => void, onReady?: () => void): Promise<void> => {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => Transition };
  if (!doc.startViewTransition || reduceMotion.matches) {
    update();
    return Promise.resolve();
  }
  // the progressive blur can't be captured live, so frost the header for the duration
  document.documentElement.classList.add('vt');
  const vt = doc.startViewTransition(update);
  // a skipped transition (e.g. a newer one started) rejects these; that is expected
  vt.ready.then(onReady, () => {});
  vt.updateCallbackDone.catch(() => {});
  transitioning++;
  return vt.finished.catch(() => {}).finally(() => {
    transitioning--;
    if (!transitioning) document.documentElement.classList.remove('vt');
  });
};

/* ── smooth scroll ────────────────────────── */
// Lenis smooths wheel/trackpad input only; touch keeps native momentum.
const lenis = reduceMotion.matches ? null : new Lenis({ autoRaf: true, lerp: 0.1, anchors: true });
const scrollInstant = (top: number) => (lenis ? lenis.scrollTo(top, { immediate: true, force: true }) : scrollTo({ top, behavior: 'instant' }));

// the progressive blur sits outside the header; keep its height in step with it
const chrome = $('.chrome');
new ResizeObserver(([entry]) => {
  document.documentElement.style.setProperty('--chrome-h', `${Math.round(entry!.borderBoxSize[0]!.blockSize)}px`);
}).observe(chrome);

/* ── toast + copy ─────────────────────────── */
const toast = $('.toast');
let toastTimer = 0;
function say(msg: string) {
  toast.textContent = msg;
  toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('on'), 1600);
}
async function copy(text: string, label = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    say(`${label} ✓`);
  } catch {
    say('Copy failed — select and copy manually');
  }
}
document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest<HTMLElement>('[data-copy]');
  if (!el) return;
  void copy(el.dataset.copy!, 'Install command copied');
  track(el.dataset.track ?? 'copy');
});

/* ── grid model ──────────────────────────── */
const stage = $('.stage');
const grid = $('#grid');
const tiles = $$<HTMLLIElement>('.tile', grid);
const faces = tiles.map((t) => $<HTMLAnchorElement>('.face', t));
const readout = $('.readout');

type Box = { x: number; y: number; r: number };
let boxes: Box[] = [];
const stageDoc = { left: 0, top: 0, height: 0 }; // cached so the lens never reads layout per frame
function measure() {
  const origin = stage.getBoundingClientRect();
  Object.assign(stageDoc, { left: origin.left + scrollX, top: origin.top + scrollY, height: origin.height });
  boxes = tiles.map((t) => {
    if (t.hidden) return { x: -1e6, y: -1e6, r: 0 };
    const b = t.getBoundingClientRect();
    return { x: b.left - origin.left + b.width / 2, y: b.top - origin.top + b.height / 2, r: b.width / 2 };
  });
}

/* ── intro: radial bloom from the grid's center ─ */
function intro() {
  if (reduceMotion.matches) return;
  measure();
  const visible = boxes.filter((b) => b.r > 0);
  const cx = visible.reduce((s, b) => s + b.x, 0) / visible.length;
  const cy = Math.min(visible.reduce((s, b) => s + b.y, 0) / visible.length, innerHeight * 0.35);
  const maxD = Math.max(...visible.map((b) => Math.hypot(b.x - cx, b.y - cy)));
  faces.forEach((f, i) => {
    const b = boxes[i]!;
    const d = Math.hypot(b.x - cx, b.y - cy) / maxD;
    f.animate(
      [
        // transform + opacity only: runs on the compositor, no per-frame paint
        { opacity: 0, transform: 'scale(0.35)' },
        { opacity: 1, transform: 'scale(1)' },
      ],
      { duration: 900, delay: 80 + d * 900 + Math.random() * 120, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
    );
  });
}

/* ── lens: a gentle, spring-driven magnification under the cursor ── */
// Exact critically damped spring (Holden, "Spring-It-On"). Frame-rate independent:
// the same half-life feels identical at 60, 120 or 144 Hz.
function spring(x: number, v: number, goal: number, halflife: number, dt: number): [number, number] {
  const y = (2 * Math.LN2) / (halflife + 1e-5);
  const j0 = x - goal;
  const j1 = v + j0 * y;
  const e = Math.exp(-y * dt);
  return [e * (j0 + j1 * dt) + goal, e * (v - j1 * y * dt)];
}
const HALF_LIFE = { pointer: 0.05, tile: 0.09, lens: 0.16 };

type Body = { x: number; y: number; s: number; vx: number; vy: number; vs: number };
const bodies: Body[] = tiles.map(() => ({ x: 0, y: 0, s: 1, vx: 0, vy: 0, vs: 0 }));
const aim = { x: 0, y: 0, vx: 0, vy: 0 }; // smoothed pointer, stage coordinates
const strength = { k: 0, v: 0, goal: 0 };
let client: { x: number; y: number } | null = null;
let loop = 0;
let last = 0;
let readoutId = '';
let lensOn = false;

const rest = (b: Body) => b.x === 0 && b.y === 0 && b.s === 1 && b.vx === 0 && b.vy === 0 && b.vs === 0;
const layer: number[] = tiles.map(() => 0);
function settle(i: number) {
  Object.assign(bodies[i]!, { x: 0, y: 0, s: 1, vx: 0, vy: 0, vs: 0 });
  faces[i]!.style.transform = '';
  faces[i]!.style.zIndex = '';
  faces[i]!.style.willChange = '';
  layer[i] = 0;
}

function tick(now: number) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  loop = 0;
  if (transitioning) return;
  const origin = { left: stageDoc.left - scrollX, top: stageDoc.top - scrollY };
  if (client) {
    [aim.x, aim.vx] = spring(aim.x, aim.vx, client.x - origin.left, HALF_LIFE.pointer, dt);
    [aim.y, aim.vy] = spring(aim.y, aim.vy, client.y - origin.top, HALF_LIFE.pointer, dt);
  }
  [strength.k, strength.v] = spring(strength.k, strength.v, strength.goal, HALF_LIFE.lens, dt);
  // a critically damped spring only approaches its goal; land it so the loop can stop
  if (Math.abs(strength.k - strength.goal) < 1e-3 && Math.abs(strength.v) < 1e-2) Object.assign(strength, { k: strength.goal, v: 0 });
  const k = Math.min(1, Math.max(0, strength.k));
  const tile = boxes.find((b) => b.r > 0)?.r ?? 40;
  // kept subtle so browsing stays calm: ~1.2x at the cursor, neighbours ease aside a little
  const R = tile * 2.4;

  let busy = strength.k !== strength.goal || Math.hypot(aim.vx, aim.vy) > 0.5;
  let nearest = -1;
  let nearestD = Infinity;
  boxes.forEach((box, i) => {
    if (box.r === 0) return;
    const dx = box.x - aim.x;
    const dy = box.y - aim.y;
    const d = Math.hypot(dx, dy);
    if (d < nearestD) {
      nearestD = d;
      nearest = i;
    }
    const raw = d > R * 1.8 ? 0 : Math.exp(-((d / R) ** 2) * 2.2) * k;
    const f = raw < 1e-3 ? 0 : raw;
    const body = bodies[i]!;
    if (f === 0 && rest(body)) return;
    // neighbours drift outward so the magnified face has room: a soft magnetic field
    const push = d < 1 ? 0 : (f * tile * 0.32) / Math.max(d, tile);
    const gx = dx * push;
    const gy = dy * push;
    const gs = 1 + 0.2 * f;
    const moving =
      Math.abs(body.x - gx) + Math.abs(body.y - gy) > 0.02 || Math.abs(body.s - gs) > 2e-4 ||
      Math.abs(body.vx) + Math.abs(body.vy) > 0.05 || Math.abs(body.vs) > 1e-3;
    if (!moving && f > 0) return; // at rest under a still cursor: no write, no wake-up
    [body.x, body.vx] = spring(body.x, body.vx, gx, HALF_LIFE.tile, dt);
    [body.y, body.vy] = spring(body.y, body.vy, gy, HALF_LIFE.tile, dt);
    [body.s, body.vs] = spring(body.s, body.vs, gs, HALF_LIFE.tile, dt);
    if (f === 0 && Math.abs(body.x) + Math.abs(body.y) < 0.05 && Math.abs(body.s - 1) < 5e-4 && Math.abs(body.vs) < 1e-3) {
      settle(i);
      return;
    }
    busy = true;
    const face = faces[i]!;
    face.style.transform = `translate3d(${body.x.toFixed(2)}px, ${body.y.toFixed(2)}px, 0) scale(${body.s.toFixed(4)})`;
    // two stacking tiers only: changing paint order re-layerizes the whole grid,
    // so a face is lifted once when it grows and dropped once when it shrinks
    const z = body.s > 1.015 ? 2 : 1;
    if (z !== layer[i]) {
      // promote only faces that are moving: layerization cost scales with layer count
      if (layer[i] === 0) face.style.willChange = 'transform';
      layer[i] = z;
      face.style.zIndex = String(z);
    }
  });

  const hit = strength.goal === 1 && nearest >= 0 && nearestD < (boxes[nearest]!.r || 40) * 1.4;
  if (hit) {
    const id = tiles[nearest]!.dataset.id!;
    if (id !== readoutId) {
      const a = getAvatar(id)!;
      readout.innerHTML = `<b>${a.id}</b> <span>${a.light} · ${a.setting}</span>`;
      readoutId = id;
    }
  }
  readout.classList.toggle('on', hit);
  readout.style.transform = `translate3d(${(aim.x + origin.left + 16).toFixed(1)}px, ${(aim.y + origin.top + 18).toFixed(1)}px, 0)`;

  if (busy) loop = requestAnimationFrame(tick);
  else {
    last = 0;
    if (strength.goal === 0) {
      stage.classList.remove('is-live'); // demote the grid layer
      client = null;
    }
  }
}
const wake = () => (loop ||= requestAnimationFrame(tick));

/** Snap everything back without animation (layout is about to change). */
function resetLens() {
  if (loop) cancelAnimationFrame(loop);
  loop = 0;
  last = 0;
  Object.assign(strength, { k: 0, v: 0, goal: 0 });
  bodies.forEach((_, i) => settle(i));
  stage.classList.remove('is-live');
  readout.classList.remove('on');
  client = null;
}

function enableLens() {
  if (lensOn || !finePointer.matches || reduceMotion.matches) return;
  lensOn = true;
  stage.addEventListener('pointerenter', measure);
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const entering = strength.k < 0.02 && strength.goal === 0;
    client = { x: e.clientX, y: e.clientY };
    if (entering) {
      // start the trail at the cursor instead of flying in from the last spot
      Object.assign(aim, { x: e.clientX - (stageDoc.left - scrollX), y: e.clientY - (stageDoc.top - scrollY), vx: 0, vy: 0 });
    }
    strength.goal = 1;
    stage.classList.add('is-live');
    wake();
  });
  stage.addEventListener('pointerleave', () => {
    strength.goal = 0; // ease out: faces glide home instead of snapping
    wake();
  });
  // smooth scrolling moves the grid under a still cursor; keep the lens tracking it
  addEventListener('scroll', () => client && (strength.goal || strength.k) && wake(), { passive: true });
}

/* ── collection filter (View Transitions) ───── */
const chips = $$<HTMLButtonElement>('.chip');
const inView = (el: Element, margin = 160) => {
  const r = el.getBoundingClientRect();
  return r.bottom > -margin && r.top < innerHeight + margin;
};
function setFilter(filter: string) {
  tiles.forEach((t) => (t.hidden = filter !== 'all' && t.dataset.collection !== filter));
  chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filter === filter)));
}
function applyFilter(filter: string) {
  resetLens();
  const chromeHeight = chrome.getBoundingClientRect().height;
  const stageTop = stage.getBoundingClientRect().top + scrollY - chromeHeight;
  const gridBelowFold = stage.getBoundingClientRect().top > innerHeight * 0.6;
  const willShow = (t: HTMLElement) => filter === 'all' || t.dataset.collection === filter;
  // Name only what can be seen before or after, so the rest rides the root cross-fade.
  const before = new Set(tiles.filter((t) => !t.hidden && inView(t)));
  const named = new Set(before);
  const after = tiles.filter(willShow);
  const shown = boxes.filter((b) => b.r > 0);
  const cols = Math.max(1, shown.filter((b) => Math.abs(b.y - (shown[0]?.y ?? 0)) < 1).length);
  const pitch = (shown[cols]?.y ?? 0) - (shown[0]?.y ?? 0) || 110;
  const visibleSlots = cols * (Math.ceil(innerHeight / pitch) + 1);
  after.slice(0, visibleSlots).forEach((t) => named.add(t));
  named.forEach((t) => (t.style.viewTransitionName = `t-${t.dataset.id}`));
  withTransition(() => {
    setFilter(filter);
    if (scrollY > stageTop || gridBelowFold) scrollInstant(stageTop);
  }).then(() => {
    named.forEach((t) => (t.style.viewTransitionName = ''));
    measure();
  });
  const url = new URL(location.href);
  if (filter === 'all') url.searchParams.delete('collection');
  else url.searchParams.set('collection', filter);
  history.replaceState(null, '', url);
  track('filter_collection', { collection: filter });
}
chips.forEach((c) => c.addEventListener('click', () => applyFilter(c.dataset.filter!)));

/* ── detail dialog ───────────────────────── */
const dialog = $<HTMLDialogElement>('#detail');
const dImg = $<HTMLImageElement>('#detail-img');
let current: Avatar | null = null;

let dlSize = 1024;
const sizeButtons = $$<HTMLButtonElement>('.seg [role="radio"]');
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function syncDownload() {
  if (!current) return;
  const a = $<HTMLAnchorElement>('#download');
  a.href = local(current, dlSize);
  a.setAttribute('download', `${current.id}-${dlSize}.webp`);
  a.textContent = `Download ${dlSize}px`;
  sizeButtons.forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.size) === dlSize)));
}

/* Full-resolution portraits: decode off the critical path, swap atomically.
   The grid already holds a decoded 128/256 copy of every visible face, so a step
   shows that instantly and upgrades to 1024 px once HTMLImageElement.decode()
   resolves; neighbours are fetched and decoded while the browser is idle. */
const tileImg = (a: Avatar) => tiles.find((t) => t.dataset.id === a.id)?.querySelector('img') ?? null;
const readySrc = (img: HTMLImageElement | null) => (img && img.complete && img.naturalWidth ? img.currentSrc : '');
// the grid's <picture> already negotiated AVIF vs WebP; follow whatever it picked
const avifOk = () => faces.some((f) => f.querySelector('img')?.currentSrc.endsWith('.avif'));
const hiUrl = (a: Avatar) => local(a, 1024, avifOk() ? 'avif' : 'webp');
type Job = { im: HTMLImageElement; done: boolean; job: Promise<HTMLImageElement> };
const decoded = new Map<string, Job>(); // url -> decoded (or in-flight) image, least recently used first
function preload(a: Avatar, priority: 'high' | 'low'): Promise<HTMLImageElement> {
  const url = hiUrl(a);
  let entry = decoded.get(url);
  if (entry) {
    decoded.delete(url); // refresh recency
    if (priority === 'high') entry.im.fetchPriority = 'high'; // a prefetch we have now landed on
  } else {
    const im = new Image();
    im.decoding = 'async';
    im.fetchPriority = priority;
    im.src = url;
    const job = im.decode().then(() => im);
    entry = { im, done: false, job };
    const self = entry;
    job.then(
      () => (self.done = true),
      () => decoded.get(url) === self && decoded.delete(url),
    );
  }
  decoded.set(url, entry);
  if (decoded.size > 10) {
    const [oldUrl, old] = decoded.entries().next().value!;
    if (!old.done) old.im.src = ''; // cancel the download, don't just forget it
    decoded.delete(oldUrl);
  }
  return entry.job;
}
/** Cancel in-flight downloads that are neither the current portrait nor a near neighbour. */
function cancelStale(keep: Set<string>) {
  for (const [url, e] of decoded) {
    if (!e.done && !keep.has(url)) {
      e.im.src = '';
      decoded.delete(url);
    }
  }
}
const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 800 }) : setTimeout(fn, 120));
let prefetchTimer = 0;
function prefetchAround(a: Avatar) {
  const list = visibleAvatars();
  const i = list.findIndex((x) => x.id === a.id);
  const near = [1, -1, 2, -2].map((d) => list[(i + d + list.length) % list.length]!);
  cancelStale(new Set([a, ...near].map(hiUrl)));
  // wait for stepping to pause before queueing neighbours, so held arrow keys don't flood the network
  clearTimeout(prefetchTimer);
  prefetchTimer = window.setTimeout(() => idle(() => a === current && near.forEach((n) => preload(n, 'low'))), 120);
}
let swapToken = 0;

function fillDetail(a: Avatar) {
  current = a;
  const col = collections.find((c) => c.id === a.collection)!;
  dialog.style.setProperty('--tint', a.backdrop);
  dialog.style.setProperty('--bg', a.backdrop);
  dImg.style.backgroundImage = `url(${thumbHashToDataURL(Uint8Array.from(atob(a.thumbhash), (c) => c.charCodeAt(0)))})`;
  const url = hiUrl(a);
  const low = readySrc(tileImg(a));
  const token = ++swapToken;
  // show the grid's decoded copy now (or the thumbhash if it never loaded); a
  // prefetched full-size image resolves in a microtask, i.e. before this frame paints
  // with nothing decoded yet, point straight at the full image: a pending src paints nothing
  // (the thumbhash shows), whereas an empty src would draw a broken-image icon
  dImg.src = low || url;
  prefetchAround(a);
  preload(a, 'high').then(
    () => token === swapToken && (dImg.src = url),
    // keep a working preview if the full image fails (404, offline)
    () => token === swapToken && !low && (dImg.src = url),
  );
  dImg.alt = a.alt;
  const kicker = $('#detail-collection');
  kicker.textContent = `${col.name} · ${String(a.order).padStart(3, '0')} / ${avatars.length}`;
  kicker.title = col.description;
  $('#detail-id').textContent = a.id;
  $('#detail-desc').textContent = `${capital(a.alt)}.`;
  $('#detail-attrs').innerHTML = [
    ['Tone', a.tone],
    ['Light', a.light],
    ['Setting', a.setting],
    ['Backdrop', `<span class="swatch" style="background:${a.backdrop}"></span>${a.backdrop}`],
  ]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join('');
  // reuse the grid's cached copy: no extra requests, no grey placeholders
  const thumb = low || local(a, 256, avifOk() ? 'avif' : 'webp');
  $('#detail-sizes').innerHTML = [64, 48, 32, 24]
    .map((n) => `<figure><img src="${thumb}" width="${n}" height="${n}" alt="" decoding="async"><figcaption>${n}</figcaption></figure>`)
    .join('');
  syncDownload();
}

function visibleAvatars() {
  return tiles.filter((t) => !t.hidden).map((t) => getAvatar(t.dataset.id!)!);
}

const faceOf = (a: Avatar) => tiles.find((t) => t.dataset.id === a.id && !t.hidden)?.querySelector<HTMLElement>('.face') ?? null;

/*
 * Corner morph for the face as it flies between the grid and the dialog.
 * Border-radius on ::view-transition-new/old doesn't clip the snapshot in Chrome,
 * so the group clips its contents and animates the radius: from the grid's circle
 * to the exact corners the portrait has inside the dialog (smooth outer corners on
 * the dialog's edge, square inner ones), and back again on close.
 */
const FACE_GROUP = '::view-transition-group(detail-face)';
function portraitCorners() {
  const r = getComputedStyle(dialog).getPropertyValue('--r').trim() || '44px';
  return matchMedia('(max-width: 860px)').matches ? `${r} ${r} 0 0` : `${r} 0 0 ${r}`;
}
function morphCorners(from: string, to: string) {
  document.documentElement.animate(
    { borderRadius: [from, to] },
    { duration: 550, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both', pseudoElement: FACE_GROUP },
  );
}

function openDetail(a: Avatar, from: HTMLElement | null) {
  resetLens();
  if (from) from.style.viewTransitionName = 'detail-face';
  withTransition(
    () => {
      if (from) from.style.viewTransitionName = '';
      dImg.style.viewTransitionName = 'detail-face';
      fillDetail(a);
      if (!dialog.open) {
        lenis?.stop();
        dialog.showModal();
      }
    },
    () => from && morphCorners('50%', portraitCorners()),
  ).then(() => (dImg.style.viewTransitionName = ''));
  track('avatar_open', { avatar_id: a.id, collection: a.collection });
}

function closeDetail() {
  if (!dialog.open || !current) return;
  const face = inView(faceOf(current) ?? document.body, 0) ? faceOf(current) : null;
  if (face) dImg.style.viewTransitionName = 'detail-face';
  withTransition(
    () => {
      dImg.style.viewTransitionName = '';
      dialog.close();
      lenis?.start();
      if (face) face.style.viewTransitionName = 'detail-face';
    },
    () => face && morphCorners(portraitCorners(), '50%'),
  ).then(() => {
    if (face) face.style.viewTransitionName = '';
    (faceOf(current!) ?? undefined)?.focus({ preventScroll: true });
  });
}

function step(dir: 1 | -1) {
  if (!current) return;
  const list = visibleAvatars();
  const i = list.findIndex((a) => a.id === current!.id);
  const next = list[(i + dir + list.length) % list.length]!;
  fillDetail(next);
  track('avatar_step', { avatar_id: next.id });
}

grid.addEventListener('click', (e) => {
  const face = (e.target as Element).closest<HTMLAnchorElement>('.face');
  if (!face || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  openDetail(getAvatar(face.closest<HTMLElement>('.tile')!.dataset.id!)!, inView(face, 0) ? face : null);
});
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeDetail();
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) closeDetail();
});
dialog.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') step(1);
  if (e.key === 'ArrowLeft') step(-1);
});
dialog.addEventListener('close', () => lenis?.start());
$('#close').addEventListener('click', closeDetail);
$('#next').addEventListener('click', () => step(1));
$('#prev').addEventListener('click', () => step(-1));
$('#copy-id').addEventListener('click', () => current && (copy(current.id, 'ID copied'), track('copy_id', { avatar_id: current.id })));
$('#copy-url').addEventListener('click', () => current && (copy(avatarUrl(current, { size: dlSize }), 'CDN URL copied'), track('copy_url', { avatar_id: current.id, size: dlSize })));
sizeButtons.forEach((b) =>
  b.addEventListener('click', () => {
    dlSize = Number(b.dataset.size);
    syncDownload();
  }),
);
$('#download').addEventListener('click', () => current && track('download', { avatar_id: current.id, size: dlSize }));

// smooth corners for browsers without corner-shape (Safari, Firefox)
const narrow = matchMedia('(max-width: 860px)');
smoothCorners(dialog, () => (narrow.matches ? [28, 28, 0, 0] : [28, 28, 28, 28]));
smoothCorners($('.code-panel'), () => [20, 20, 20, 20]);

/* ── seed playground ─────────────────────── */
const seedInput = $<HTMLInputElement>('#seed-input');
const seedFace = $<HTMLImageElement>('#seed-face');
const seedCode = $('#seed-code');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
let seedTimer = 0;
let lastSeedId = '';
function renderSeed(fromInput: boolean) {
  const seed = seedInput.value;
  const a = pickAvatar(seed);
  seedCode.innerHTML = `pickAvatar(${esc(JSON.stringify(seed))})<br>→ <b>${a.id}</b>`;
  if (a.id === lastSeedId) return;
  lastSeedId = a.id;
  const swap = () => {
    seedFace.src = local(a, 512);
    seedFace.alt = a.alt;
    seedFace.style.background = a.backdrop;
  };
  if (fromInput) void withTransition(swap);
  else swap();
}
seedInput.addEventListener('input', () => {
  renderSeed(true);
  clearTimeout(seedTimer);
  seedTimer = window.setTimeout(() => track('seed_try'), 1200);
});

const people: [string, string][] = [
  ['Ada Brennan', 'ada@example.com'],
  ['Kenji Watanabe', 'kenji.w'],
  ['Amara Okafor', 'amara@studio.io'],
  ['Lucas Moreau', 'user_10293'],
  ['Priya Raman', 'priya.r@team.dev'],
  ['Mateo Silva', 'mateo'],
];
$('#people').innerHTML = people
  .map(([name, seed]) => {
    const a = pickAvatar(seed, { collection: ['everyday', 'professional'] });
    return `<li><img src="${local(a, 128)}" alt="" width="36" height="36" loading="lazy" style="background:${a.backdrop}"><span>${esc(name)}<small>${esc(seed)} → ${a.id}</small></span></li>`;
  })
  .join('');

/* ── usage: example tabs + copy ───────────── */
const tabs = $$<HTMLButtonElement>('.code-bar [role="tab"]');
function selectTab(tab: HTMLButtonElement, focus = false) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')!)!.classList.toggle('on', on);
  });
  if (focus) tab.focus();
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => {
    selectTab(tab);
    track('usage_tab', { tab: tab.textContent ?? '' });
  });
  tab.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    selectTab(tabs[(i + step + tabs.length) % tabs.length]!, true);
  });
});
$('.code-copy').addEventListener('click', () => {
  const panel = $('.code-stack pre.on');
  void copy(panel.textContent ?? '', 'Snippet copied');
  track('copy_snippet', { tab: panel.id });
});

/* ── boot ───────────────────────────────── */
const initial = new URL(location.href).searchParams.get('collection');
if (initial && collections.some((c) => c.id === initial)) setFilter(initial);
renderSeed(false);
intro();
enableLens();
finePointer.addEventListener('change', enableLens);
addEventListener('resize', measure, { passive: true });
document.fonts?.ready.then(measure);
