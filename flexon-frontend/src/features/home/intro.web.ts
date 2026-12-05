/**
 * The FLEXON home's "Serve" intro, night match broadcast (D-31, D-33; `docs/design/directions/home-v4/README.md`,
 * "The intro"). About 2 s: the match-open wordmark in a dark arena docks into the top bar, a ball served from it
 * bounces once in each business (in the organiser's order) and that tile's floodlights strike, its picture comes up
 * and its plate wipes in; PLAY's name catches a light sweep; the ticker comes up. Web Animations on transform and
 * opacity only. The actors live on one fixed layer over the page, measured from the settled layout before anything
 * moves. Timings are `broadcast.intro` in `src/theme/tokens.ts`.
 */
import { eco } from '@/copy/eco';
import { broadcast, cubicBezier } from '@/theme';

const EO = cubicBezier('out');
const EIO = cubicBezier('inOut');
const UP = `cubic-bezier(${broadcast.gravity.up.join(',')})`;
const DOWN = `cubic-bezier(${broadcast.gravity.down.join(',')})`;
const TM = broadcast.intro;
const DARK = broadcast.dark;

type Box = { x: number; y: number; w: number; h: number };
type Opts = { d: number; at?: number; e?: string; fill?: FillMode };

const box = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
const one = (root: ParentNode, sel: string): HTMLElement | null => root.querySelector<HTMLElement>(sel);
const all = (root: ParentNode, sel: string): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>(sel));

/** One run of animations and actors, cleaned up as one. */
class Run {
  readonly anims: Animation[] = [];
  private readonly resets: (() => void)[] = [];
  constructor(readonly layer: HTMLElement) {}
  a(el: Element | null, kf: Keyframe[], o: Opts): void {
    if (!el) return;
    this.anims.push(el.animate(kf, { duration: o.d, delay: o.at ?? 0, easing: o.e ?? EO, fill: o.fill ?? 'both' }));
  }
  actor(cls: string, x: number, y: number, w: number, h: number): HTMLDivElement {
    const d = document.createElement('div');
    d.className = cls;
    d.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    this.layer.appendChild(d);
    return d;
  }
  origin(el: HTMLElement | null, value: string): void {
    if (!el) return;
    const old = el.style.transformOrigin;
    el.style.transformOrigin = value;
    this.resets.push(() => (el.style.transformOrigin = old));
  }
  cleanup(): void {
    for (const an of this.anims) an.cancel();
    this.anims.length = 0;
    this.layer.remove();
    for (const reset of this.resets) reset();
    this.resets.length = 0;
  }
}

/** The light sweep: the window moves across, its hot copy moves back, so the copy stays on the type. */
export function sweep(run: Pick<Run, 'a'>, host: HTMLElement | null, at: number, d: number): void {
  const sw = host ? one(host, '.fx-sw') : null;
  const inner = sw?.firstElementChild;
  if (!host || !sw || !inner) return;
  const w = host.offsetWidth;
  const ww = sw.offsetWidth;
  const x0 = -ww;
  const x1 = w + ww * 0.1;
  run.a(sw, [{ opacity: 1, transform: `translateX(${x0}px)` }, { opacity: 1, transform: `translateX(${x1}px)` }], { d, at, e: EIO, fill: 'none' });
  run.a(inner, [{ transform: `translateX(${-x0}px)` }, { transform: `translateX(${-x1}px)` }], { d, at, e: EIO, fill: 'none' });
}

/** Where the ball lands: the middle of the picture that shows beside or above the plate. */
function aim(t: HTMLElement): { x: number; y: number } {
  const T = box(t);
  const body = one(t, '.fx-body');
  const fade = one(t, '.fx-fade');
  if (!body || !fade) return { x: T.x + T.w / 2, y: T.y + T.h / 2 };
  const B = box(body);
  const F = box(fade);
  if (B.w > T.w - 2) return { x: T.x + T.w * 0.5, y: T.y + (F.y - T.y) * 0.62 };
  const l = F.x + F.w * 0.5;
  return { x: l + (T.x + T.w - l) * 0.5, y: T.y + T.h * 0.58 };
}

/** One tile: its floodlights strike, the dark lifts, the plate wipes in like a lower third. */
function lightTile(run: Run, t: HTMLElement, L: number): void {
  const soon = t.classList.contains('fx-tile--soon');
  const hero = t.classList.contains('fx-tile--hero');
  run.a(one(t, '.fx-dark'), [{ opacity: DARK.unlit }, { opacity: soon ? DARK.soon : DARK.lit }], { d: soon ? 380 : 600, at: L + (soon ? 40 : 110) });
  for (const img of all(t, '.fx-media img')) run.a(img, [{ transform: 'scale(1.08)' }, { transform: 'none' }], { d: 700, at: L });
  if (!soon) run.a(one(t, '.fx-cones'), [{ opacity: 0, transform: 'scaleY(.86)' }, { opacity: 1, transform: 'none' }], { d: 360, at: L + 40 });
  all(t, '.fx-lamp').forEach((lamp, j) => {
    const at = L + j * 45;
    const bulb = one(lamp, '.fx-bulb');
    if (soon) {
      // Its lights sputter and fail: the business is not open yet.
      run.a(bulb, [{ opacity: 0 }, { opacity: 0.9, offset: 0.12 }, { opacity: 0, offset: 0.26 }, { opacity: 0.6, offset: 0.42 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { d: 520, at, e: 'linear' });
      return;
    }
    run.a(bulb, [{ opacity: 0 }, { opacity: 1, offset: 0.22 }, { opacity: 0.25, offset: 0.42 }, { opacity: 1 }], { d: 170, at, e: 'linear' });
  });
  if (!soon) {
    run.a(one(t, '.fx-haze'), [{ opacity: 0 }, { opacity: 1 }], { d: 520, at: L + 40 });
    run.a(one(t, '.fx-bloom'), [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], { d: 460, at: L + 70 });
  }
  const body = one(t, '.fx-body');
  const fade = one(t, '.fx-fade');
  run.origin(body, '0 50%');
  run.a(body, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { d: 280, at: L + 90 });
  if (fade) {
    const F = box(fade);
    const side = F.h > F.w;
    run.origin(fade, side ? '50% 0' : '0 50%');
    run.a(fade, [{ transform: side ? 'scaleY(0)' : 'scaleX(0)' }, { transform: 'none' }], { d: 300, at: L + 50 });
  }
  all(t, '.fx-chip').forEach((chip, j) => run.a(chip, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { d: 220, at: L + 140 + j * 70 }));
  run.a(one(t, '.fx-tag'), [{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'none' }], { d: 220, at: L + 190 });
  all(t, '.fx-nl').forEach((l, j) => run.a(l, [{ transform: 'translateY(112%)' }, { transform: 'none' }], { d: hero ? 380 : 320, at: L + 220 + j * 28 }));
  run.a(one(t, '.fx-line'), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { d: 260, at: L + 320 });
  run.a(one(t, '.fx-pill'), [{ opacity: 0, transform: 'translateX(12px)' }, { opacity: 1, transform: 'none' }], { d: 240, at: L + 300 });
}

function ballActor(run: Run, size: number, ball: string, ghost: boolean): { b: HTMLDivElement; y: HTMLDivElement; sq: HTMLDivElement } {
  const b = run.actor(ghost ? 'fx-ghost' : '', 0, 0, size, size);
  const y = document.createElement('div');
  y.className = 'fx-y';
  const sq = document.createElement('div');
  sq.className = 'fx-sq';
  sq.innerHTML = ball;
  y.appendChild(sq);
  b.appendChild(y);
  return { b, y, sq };
}

export type Intro = {
  /** Settles when every animation has finished (played out or skipped). */
  finished: Promise<void>;
  /** Jumps every animation to its end: the settled screen at once. */
  skip: () => void;
  /** Cancels what is left and removes the actors; the page's own styles are the settled screen. */
  cleanup: () => void;
};

/**
 * Plays the intro over `root` (the home: its bar, tiles and ticker). Returns null when the page is not laid out
 * as expected (no tiles), so the caller shows the settled screen.
 */
export function playIntro(root: HTMLElement): Intro | null {
  const tiles = all(root, '.fx-tile[data-key]');
  const mk = one(root, '.fx-bar .fx-mk');
  const markBall = mk ? one(mk, '.fx-ball') : null;
  const bug = one(root, '.fx-bar .fx-bug');
  const tick = one(root, '.fx-tick');
  const tilesBox = one(root, '.fx-tiles');
  if (!tiles.length || !mk || !markBall || !bug || !tick || !tilesBox) return null;

  const layer = document.createElement('div');
  layer.className = 'fx-ia';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const run = new Run(layer);

  const W = root.offsetWidth;
  const S = W >= 1000 ? 60 : W >= 700 ? 50 : 40;
  const ball = markBall.innerHTML;
  // Measure everything before anything moves.
  const M = box(mk);
  const bb = box(markBall);
  const TL = box(tilesBox);
  const viewH = Math.min(TL.h, window.innerHeight - TL.y);
  const aims = tiles.map(aim);

  // 1. The match-open graphic: the mark, big, in the middle of the dark arena.
  const targetW = W >= 1000 ? 600 : W >= 700 ? 470 : Math.min(300, W - 60);
  const k = targetW / M.w;
  const cx = TL.x + TL.w / 2;
  const cy = TL.y + viewH * 0.44;
  const gx = cx - (M.w * k) / 2;
  const gy = cy - (M.h * k) / 2 - (W >= 1000 ? 26 : 16);
  const T0 = `translate(${gx - M.x}px,${gy - M.y}px) scale(${k})`;
  const glow = run.actor('fx-ia-glow', cx - targetW * 0.9, cy - targetW * 0.62, targetW * 1.8, targetW * 1.24);
  run.a(glow, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none', offset: 0.35 }, { opacity: 0, transform: 'scale(1.1)' }], { d: 1100, e: 'linear' });
  const g = run.actor('fx-ia-g fx-mk', M.x, M.y, M.w, M.h);
  g.innerHTML = mk.innerHTML;
  run.a(g, [{ transform: T0, offset: 0 }, { transform: T0, offset: TM.dock / TM.docked, easing: EIO }, { transform: 'none', offset: 1 }], { d: TM.docked, e: 'linear' });
  run.a(g, [{ opacity: 1 }, { opacity: 0 }], { d: 1, at: TM.docked, fill: 'forwards' });
  run.a(one(g, '.fx-ball'), [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'none' }], { d: 260, at: TM.pop });
  run.a(one(g, '.fx-wmt'), [{ transform: 'translateY(105%)' }, { transform: 'none' }], { d: 340, at: TM.rise });
  sweep(run, one(g, '.fx-wm'), TM.sweepLogo, 340);
  // The scorebug strip under it.
  const bfs = W >= 1000 ? 30 : W >= 700 ? 24 : 18;
  const cb = run.actor('fx-ia-cbug', gx + 4, gy + M.h * k + (W >= 1000 ? 14 : 10), M.w * k * 1.1, Math.round(bfs * 1.75));
  cb.style.fontSize = `${bfs}px`;
  cb.style.width = 'auto';
  const strip = document.createElement('span');
  strip.className = 'fx-bug';
  const words = document.createElement('span');
  words.textContent = eco.home.tagline;
  strip.appendChild(words);
  cb.appendChild(strip);
  run.a(cb, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { d: 260, at: TM.bug });
  run.a(words, [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { d: 220, at: TM.bug + 90 });
  run.a(cb, [{ opacity: 1 }, { opacity: 0 }], { d: 200, at: TM.dock, fill: 'forwards' });
  // The real mark appears where the graphic docks; its strip wipes out of it.
  run.a(mk, [{ opacity: 0 }, { opacity: 1 }], { d: 1, at: TM.docked });
  run.origin(bug, '0 50%');
  run.a(bug, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { d: 260, at: TM.docked - 30 });
  run.a(bug.firstElementChild, [{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { d: 220, at: TM.docked + 60 });

  // 2. The serve: a ball leaves the graphic's ball and bounces once in each business.
  const P0 = { x: gx + (bb.x - M.x + bb.w / 2) * k, y: gy + (bb.y - M.y + bb.h / 2) * k };
  const s0 = (bb.w * k) / S;
  const land = tiles.map((_, i) => TM.land[Math.min(i, TM.land.length - 1)] ?? TM.land[0]);
  const P = [P0, ...aims];
  const T = [0, ...land.map((l) => l - TM.serve)];
  const last = (arr: number[]) => arr[arr.length - 1] ?? 0;
  const END = last(T) + 240;
  const off = (t: number) => Math.min(1, t / END);
  const at = (i: number) => P[i] ?? P0;
  const ground: Keyframe[] = P.map((p, i) => ({ offset: off(T[i] ?? 0), easing: 'linear', transform: `translate(${p.x - S / 2}px,${p.y - S / 2}px) scale(${i === 0 ? s0 : 1})` }));
  const Lp = at(P.length - 1);
  ground.push({ offset: 1, transform: `translate(${Lp.x - S / 2}px,${Lp.y - S / 2}px)` });
  const ky: Keyframe[] = [];
  const ksh: Keyframe[] = [];
  const ks: Keyframe[] = [{ offset: 0, transform: 'none' }];
  for (let j = 0; j < P.length - 1; j += 1) {
    const a = at(j);
    const b = at(j + 1);
    const t0 = T[j] ?? 0;
    const t1 = T[j + 1] ?? t0;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const h = j === 0 ? Math.max(90, d * 0.4) : Math.max(34, Math.min(140, d * 0.34));
    ky.push({ offset: off(t0), transform: 'translateY(0)', easing: UP }, { offset: off((t0 + t1) / 2), transform: `translateY(${-h}px)`, easing: DOWN });
    ksh.push(
      { offset: off(t0), transform: `translate(${a.x - S * 0.5}px,${a.y + S * 0.34}px) scale(1)`, opacity: j === 0 ? 0 : 0.8, easing: 'linear' },
      { offset: off((t0 + t1) / 2), transform: `translate(${(a.x + b.x) / 2 - S * 0.5}px,${(a.y + b.y) / 2 + S * 0.34}px) scale(.45)`, opacity: j === 0 ? 0 : 0.3, easing: 'linear' },
    );
  }
  ky.push({ offset: off(last(T)), transform: 'translateY(0)', easing: UP }, { offset: 1, transform: `translateY(${-S * 0.5}px)` });
  ksh.push(
    { offset: off(last(T)), transform: `translate(${Lp.x - S * 0.5}px,${Lp.y + S * 0.34}px) scale(1)`, opacity: 0.8 },
    { offset: 1, transform: `translate(${Lp.x - S * 0.5}px,${Lp.y + S * 0.34}px) scale(.6)`, opacity: 0 },
  );
  for (const t of T.slice(1)) ks.push({ offset: off(Math.max(0, t - 36)), transform: 'none' }, { offset: off(t), transform: 'scale(1.2,.8)' }, { offset: off(t + 60), transform: 'none' });
  ks.push({ offset: 1, transform: 'none' });
  const sh = run.actor('fx-ia-shadow', 0, 0, S, S * 0.3);
  run.a(sh, ksh, { d: END, at: TM.serve, e: 'linear' });
  // The ball and a short tracking trail behind it (three ghosts, like a broadcast ball tracker).
  for (const [lag, alpha] of [[0, 1], [26, 0.34], [52, 0.18], [78, 0.09]] as const) {
    const { b, y, sq } = ballActor(run, S, ball, lag > 0);
    run.a(b, ground, { d: END, at: TM.serve + lag, e: 'linear' });
    run.a(y, ky, { d: END, at: TM.serve + lag, e: 'linear' });
    run.a(sq, ks, { d: END, at: TM.serve + lag, e: 'linear' });
    run.a(sq.firstElementChild, [{ opacity: 0 }, { opacity: alpha }], { d: 1, at: TM.serve + lag });
    run.a(sq.firstElementChild, [{ opacity: alpha }, { opacity: 0 }], { d: 200, at: last(land) + 60 + lag, fill: 'forwards' });
  }

  // 3. Each bounce: a ball mark on the court, and that business's floodlights strike.
  tiles.forEach((t, i) => {
    const p = at(i + 1);
    const L = land[i] ?? TM.land[0];
    const spot = run.actor('fx-ia-spot', p.x - S * 0.9, p.y + S * 0.34 - S * 0.32, S * 1.8, S * 0.64);
    run.a(spot, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: 0.2 }, { opacity: 0, transform: 'scale(1.2)' }], { d: 560, at: L, e: 'linear' });
    const ring = run.actor('fx-ia-ring', p.x - S * 0.8, p.y + S * 0.34 - S * 0.28, S * 1.6, S * 0.56);
    run.a(ring, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 0.95, transform: 'scale(.42)', offset: 0.03 }, { opacity: 0, transform: 'scale(1.7)' }], { d: 360, at: L });
    lightTile(run, t, L);
  });

  // 4. The big tile's name catches the light: a broadcast sweep across the type and its plate.
  const hero = tiles[0];
  if (hero) {
    sweep(run, one(hero, '.fx-nm'), TM.land[0] + 600, 480);
    const body = one(hero, '.fx-body');
    run.a(one(hero, '.fx-streak'), [{ opacity: 1, transform: 'translateX(-100%)' }, { opacity: 1, transform: `translateX(${(body?.offsetWidth ?? 0) * 1.1}px)` }], { d: 560, at: TM.land[0] + 560, e: EIO, fill: 'none' });
  }

  // 5. The house lights (in light, the arena gives way to the light canvas) and the ticker.
  run.a(one(root, '.fx-arena'), [{ opacity: 1 }, { opacity: 0 }], { d: 460, at: TM.arena });
  run.a(tick, [{ opacity: 0 }, { opacity: 1 }], { d: 160, at: TM.ticker });
  run.a(one(tick, '.fx-tick-tag'), [{ transform: 'translateX(-101%)' }, { transform: 'none' }], { d: 280, at: TM.ticker });
  run.a(one(tick, '.fx-tick-view'), [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { d: 300, at: TM.ticker + 120 });
  run.a(one(tick, '.fx-pause'), [{ opacity: 0 }, { opacity: 1 }], { d: 200, at: TM.ticker + 200 });

  return {
    finished: Promise.all(run.anims.map((an) => an.finished)).then(
      () => undefined,
      () => undefined,
    ),
    skip: () => {
      for (const an of run.anims) {
        try {
          an.finish();
        } catch {
          // An animation with an endless timing cannot finish; there is none here.
        }
      }
    },
    cleanup: () => run.cleanup(),
  };
}
