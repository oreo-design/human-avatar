import { thumbHashToDataURL } from 'thumbhash';
import { avatars, collections, getAvatar, pickAvatar, avatarUrl, type Avatar } from 'human-avatar';
import { track } from './analytics';

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const local = (a: Avatar, size: number, format: 'webp' | 'avif' = 'webp') => avatarUrl(a, { size, format, baseUrl: '/' });

type Transition = { finished: Promise<void>; ready: Promise<void>; updateCallbackDone: Promise<void> };
let transitioning = 0;
/** Runs `update` inside a same-document view transition when supported; resolves when the visuals settle. */
const withTransition = (update: () => void): Promise<void> => {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => Transition };
  if (!doc.startViewTransition || reduceMotion.matches) {
    update();
    return Promise.resolve();
  }
  const vt = doc.startViewTransition(update);
  // a skipped transition (e.g. a newer one started) rejects these; that is expected
  vt.ready.catch(() => {});
  vt.updateCallbackDone.catch(() => {});
  transitioning++;
  return vt.finished.catch(() => {}).finally(() => transitioning--);
};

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
const spotlight = $('.spotlight');

type Box = { x: number; y: number; r: number };
let boxes: Box[] = [];
function measure() {
  const origin = stage.getBoundingClientRect();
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
        { opacity: 0, transform: 'scale(0.35)', filter: 'blur(8px) grayscale(1)' },
        { opacity: 1, transform: 'scale(1)', filter: 'blur(0) grayscale(0)' },
      ],
      { duration: 900, delay: 80 + d * 900 + Math.random() * 120, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
    );
  });
}

/* ── lens: magnetic magnification + spotlight ── */
let pointer: { x: number; y: number } | null = null;
let raf = 0;
let lensOn = false;
const touched = new Set<number>();

function frame() {
  raf = 0;
  if (!pointer || transitioning) return;
  const tile = boxes.find((b) => b.r > 0)?.r ?? 40;
  const R = tile * 4.2;
  spotlight.style.setProperty('--x', `${pointer.x}px`);
  spotlight.style.setProperty('--y', `${pointer.y}px`);
  spotlight.style.setProperty('--r', `${R * 0.55}px`);
  let nearest = -1;
  let nearestD = Infinity;
  boxes.forEach((b, i) => {
    if (b.r === 0) return;
    const dx = b.x - pointer!.x;
    const dy = b.y - pointer!.y;
    const d = Math.hypot(dx, dy);
    if (d < nearestD) {
      nearestD = d;
      nearest = i;
    }
    const face = faces[i]!;
    if (d > R * 1.6) {
      if (touched.has(i)) {
        face.style.transform = '';
        face.style.zIndex = '';
        touched.delete(i);
      }
      return;
    }
    const f = Math.exp(-((d / R) ** 2) * 2.2);
    const scale = 1 + 0.62 * f;
    // push neighbours outward so the magnified face has room — a soft magnetic field
    const push = d < 1 ? 0 : (f * tile * 1.15) / Math.max(d, tile);
    face.style.transform = `translate3d(${dx * push}px, ${dy * push}px, 0) scale(${scale.toFixed(3)})`;
    face.style.zIndex = String(3 + Math.round(f * 100));
    touched.add(i);
  });
  if (nearest >= 0 && nearestD < (boxes[nearest]!.r || 40) * 1.4) {
    const a = getAvatar(tiles[nearest]!.dataset.id!)!;
    readout.innerHTML = `<b>${a.id}</b> <span>${a.light} · ${a.setting}</span>`;
    readout.classList.add('on');
  } else {
    readout.classList.remove('on');
  }
}

function resetLens() {
  touched.forEach((i) => {
    faces[i]!.style.transform = '';
    faces[i]!.style.zIndex = '';
  });
  touched.clear();
  stage.classList.remove('is-lit');
  readout.classList.remove('on');
  pointer = null;
}

function enableLens() {
  if (lensOn || !finePointer.matches || reduceMotion.matches) return;
  lensOn = true;
  stage.addEventListener('pointerenter', measure);
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const origin = stage.getBoundingClientRect();
    pointer = { x: e.clientX - origin.left, y: e.clientY - origin.top };
    readout.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
    stage.classList.add('is-lit');
    raf ||= requestAnimationFrame(frame);
  });
  stage.addEventListener('pointerleave', resetLens);
  addEventListener('scroll', () => { if (pointer) resetLens(); }, { passive: true });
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
  const stageTop = stage.getBoundingClientRect().top + scrollY - 120;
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
    if (scrollY > stageTop) scrollTo({ top: stageTop, behavior: 'instant' });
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

function fillDetail(a: Avatar) {
  current = a;
  const col = collections.find((c) => c.id === a.collection)!;
  dImg.style.setProperty('--bg', a.backdrop);
  dImg.style.backgroundImage = `url(${thumbHashToDataURL(Uint8Array.from(atob(a.thumbhash), (c) => c.charCodeAt(0)))})`;
  dImg.src = local(a, 1024);
  dImg.alt = a.alt;
  $('#detail-collection').textContent = `${col.name} · #${String(a.order).padStart(3, '0')} of ${avatars.length}`;
  $('#detail-id').textContent = a.id;
  $('#detail-desc').textContent = col.description;
  $('#detail-attrs').innerHTML = [
    ['Tone', a.tone],
    ['Light', a.light],
    ['Setting', a.setting],
    ['Backdrop', `<span class="swatch" style="background:${a.backdrop}"></span>${a.backdrop}`],
  ]
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
    .join('');
  $<HTMLAnchorElement>('#download').href = local(a, 1024);
  $<HTMLAnchorElement>('#download').setAttribute('download', `${a.id}.webp`);
}

function visibleAvatars() {
  return tiles.filter((t) => !t.hidden).map((t) => getAvatar(t.dataset.id!)!);
}

const faceOf = (a: Avatar) => tiles.find((t) => t.dataset.id === a.id && !t.hidden)?.querySelector<HTMLElement>('.face') ?? null;

function openDetail(a: Avatar, from: HTMLElement | null) {
  resetLens();
  if (from) from.style.viewTransitionName = 'detail-face';
  withTransition(() => {
    if (from) from.style.viewTransitionName = '';
    dImg.style.viewTransitionName = 'detail-face';
    fillDetail(a);
    if (!dialog.open) dialog.showModal();
  }).then(() => (dImg.style.viewTransitionName = ''));
  track('avatar_open', { avatar_id: a.id, collection: a.collection });
}

function closeDetail() {
  if (!dialog.open || !current) return;
  const face = inView(faceOf(current) ?? document.body, 0) ? faceOf(current) : null;
  if (face) dImg.style.viewTransitionName = 'detail-face';
  withTransition(() => {
    dImg.style.viewTransitionName = '';
    dialog.close();
    if (face) face.style.viewTransitionName = 'detail-face';
  }).then(() => {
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
$('#close').addEventListener('click', closeDetail);
$('#next').addEventListener('click', () => step(1));
$('#prev').addEventListener('click', () => step(-1));
$('#copy-id').addEventListener('click', () => current && (copy(current.id, 'ID copied'), track('copy_id', { avatar_id: current.id })));
$('#copy-url').addEventListener('click', () => current && (copy(avatarUrl(current, { size: 512 }), 'CDN URL copied'), track('copy_url', { avatar_id: current.id })));
$('#download').addEventListener('click', () => current && track('download', { avatar_id: current.id }));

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

/* ── boot ───────────────────────────────── */
const initial = new URL(location.href).searchParams.get('collection');
if (initial && collections.some((c) => c.id === initial)) setFilter(initial);
renderSeed(false);
intro();
enableLens();
finePointer.addEventListener('change', enableLens);
addEventListener('resize', measure, { passive: true });
document.fonts?.ready.then(measure);
