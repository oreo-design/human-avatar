/**
 * Smooth (continuous) corners.
 *
 * Chromium 139+ draws them natively with `corner-shape: squircle` (see style.css).
 * Elsewhere we clip the element with a path built like Figma's "corner smoothing"
 * (smoothing 0.6 ≈ Apple's continuous corners), and rebuild it whenever the box resizes.
 */
export const nativeSquircle = typeof CSS !== 'undefined' && CSS.supports('corner-shape', 'squircle');

const rad = (deg: number) => (deg * Math.PI) / 180;

function corner(r: number, smoothing: number, budget: number) {
  let p = (1 + smoothing) * r;
  if (p > budget) {
    smoothing = Math.max(0, Math.min(smoothing, budget / r - 1));
    p = Math.min(p, budget);
  }
  const arcMeasure = 90 * (1 - smoothing);
  const arc = Math.sin(rad(arcMeasure / 2)) * r * Math.SQRT2;
  const alpha = (90 - arcMeasure) / 2;
  const p3p4 = r * Math.tan(rad(alpha / 2));
  const beta = 45 * smoothing;
  const c = p3p4 * Math.cos(rad(beta));
  const d = c * Math.tan(rad(beta));
  const b = (p - arc - c - d) / 3;
  const a = 2 * b;
  return { a, b, c, d, p, arc, r };
}

/** Path for a w×h box with per-corner radii [top-left, top-right, bottom-right, bottom-left]. */
export function squirclePath(w: number, h: number, radii: readonly number[], smoothing = 0.6): string {
  const budget = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = radii.map((r) => corner(Math.min(r, budget), smoothing, budget)) as ReturnType<typeof corner>[];
  const f = (n: number) => +n.toFixed(3);
  const seg: string[] = [`M ${f(w - tr!.p)} 0`];
  if (tr!.r) seg.push(`c ${f(tr!.a)} 0 ${f(tr!.a + tr!.b)} 0 ${f(tr!.a + tr!.b + tr!.c)} ${f(tr!.d)}`, `a ${f(tr!.r)} ${f(tr!.r)} 0 0 1 ${f(tr!.arc)} ${f(tr!.arc)}`, `c ${f(tr!.d)} ${f(tr!.c)} ${f(tr!.d)} ${f(tr!.b + tr!.c)} ${f(tr!.d)} ${f(tr!.a + tr!.b + tr!.c)}`);
  seg.push(`L ${f(w)} ${f(h - br!.p)}`);
  if (br!.r) seg.push(`c 0 ${f(br!.a)} 0 ${f(br!.a + br!.b)} ${f(-br!.d)} ${f(br!.a + br!.b + br!.c)}`, `a ${f(br!.r)} ${f(br!.r)} 0 0 1 ${f(-br!.arc)} ${f(br!.arc)}`, `c ${f(-br!.c)} ${f(br!.d)} ${f(-(br!.b + br!.c))} ${f(br!.d)} ${f(-(br!.a + br!.b + br!.c))} ${f(br!.d)}`);
  seg.push(`L ${f(bl!.p)} ${f(h)}`);
  if (bl!.r) seg.push(`c ${f(-bl!.a)} 0 ${f(-(bl!.a + bl!.b))} 0 ${f(-(bl!.a + bl!.b + bl!.c))} ${f(-bl!.d)}`, `a ${f(bl!.r)} ${f(bl!.r)} 0 0 1 ${f(-bl!.arc)} ${f(-bl!.arc)}`, `c ${f(-bl!.d)} ${f(-bl!.c)} ${f(-bl!.d)} ${f(-(bl!.b + bl!.c))} ${f(-bl!.d)} ${f(-(bl!.a + bl!.b + bl!.c))}`);
  seg.push(`L 0 ${f(tl!.p)}`);
  if (tl!.r) seg.push(`c 0 ${f(-tl!.a)} 0 ${f(-(tl!.a + tl!.b))} ${f(tl!.d)} ${f(-(tl!.a + tl!.b + tl!.c))}`, `a ${f(tl!.r)} ${f(tl!.r)} 0 0 1 ${f(tl!.arc)} ${f(-tl!.arc)}`, `c ${f(tl!.c)} ${f(-tl!.d)} ${f(tl!.b + tl!.c)} ${f(-tl!.d)} ${f(tl!.a + tl!.b + tl!.c)} ${f(-tl!.d)}`);
  seg.push('Z');
  return seg.join(' ');
}

/**
 * Keeps `el` clipped to a smooth-cornered path when the browser can't draw one.
 * `radii` is read on every resize so it can follow media queries.
 */
export function smoothCorners(el: HTMLElement, radii: () => readonly number[]) {
  if (nativeSquircle) return;
  el.classList.add('squircle-clip');
  new ResizeObserver(([entry]) => {
    const box = entry!.borderBoxSize[0]!;
    if (!box.inlineSize || !box.blockSize) return;
    el.style.clipPath = `path('${squirclePath(box.inlineSize, box.blockSize, radii())}')`;
  }).observe(el);
}
