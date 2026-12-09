/**
 * The FLEXON home's arrival (the logo mark's intro), once per visit, never under reduced motion. The mark draws on
 * the veil (CSS, `homeCss`), then docks into the bar's logo while the veil sweeps off at the brand angle, the tiles
 * slide in along it one after another, PLAY's panel content rises, and the lime band comes up. `playLate` is the
 * short version for a slow load, after the static page's veil has already swept off. Web Animations on transform and
 * opacity only, measured from the settled layout before anything moves. Timings are `homeIntro` in tokens.
 */
import { cubicBezier } from '@/theme';

import { forward } from './homeCss';
import { INTRO } from './introTiming';

const EO = cubicBezier('out');
const EIO = cubicBezier('inOut');
const A = INTRO.arrive;

type Opts = { d: number; at?: number; e?: string; fill?: FillMode };
export type Arrival = { finished: Promise<void>; skip: () => void; cleanup: () => void };

const one = (root: ParentNode, sel: string): HTMLElement | null => root.querySelector<HTMLElement>(sel);
const all = (root: ParentNode, sel: string): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>(sel));
/** Back along the brand angle by `dist` px: where a tile slides in from. */
const back = (dist: number) => `translate(${(-forward.x * dist).toFixed(1)}px,${(-forward.y * dist).toFixed(1)}px)`;
const PANEL = '.hm-pan .hm-chip, .hm-pan .hm-name, .hm-pan .hm-line, .hm-pan .hm-pill';

class Run {
  readonly anims: Animation[] = [];
  a(el: Element | null | undefined, kf: Keyframe[], o: Opts): void {
    if (!el) return;
    this.anims.push(el.animate(kf, { duration: o.d, delay: o.at ?? 0, easing: o.e ?? EO, fill: o.fill ?? 'both' }));
  }
  cancel(): void {
    for (const an of this.anims) an.cancel();
    this.anims.length = 0;
  }
  done(): Arrival {
    return {
      finished: Promise.all(this.anims.map((an) => an.finished))
        .then(() => undefined)
        .catch(() => undefined),
      skip: () => this.cancel(),
      cleanup: () => this.cancel(),
    };
  }
}

/** The full arrival; null when the page is not there to measure (nothing plays). */
export function playArrival(root: HTMLElement): Arrival | null {
  const mk = one(root, '.hm-mk');
  const box = one(root, '.hm-mk-box');
  const sym = one(root, '.hm-logo-sym');
  const veil = one(root, '.hm-veil');
  const tiles = all(root, '.hm-tiles > li');
  if (!mk || !box || !sym || !veil || tiles.length === 0) return null;
  const run = new Run();
  // The mark flies to the bar's symbol: scaled about its own centre so its box lands on the symbol's.
  const b = box.getBoundingClientRect();
  const s = sym.getBoundingClientRect();
  const k = s.height / b.height;
  const m = mk.getBoundingClientRect();
  const mc = { x: m.left + m.width / 2, y: m.top + m.height / 2 };
  const bc = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  const dx = s.left + s.width / 2 - (mc.x + (bc.x - mc.x) * k);
  const dy = s.top + s.height / 2 - (mc.y + (bc.y - mc.y) * k);
  run.a(mk, [{ transform: 'none' }, { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${k.toFixed(4)})` }], { d: A.dock.d, at: A.dock.at, e: EIO });
  run.a(mk, [{ opacity: 1 }, { opacity: 0 }], { d: 1, at: A.dock.at + A.dock.d });
  run.a(sym, [{ opacity: 0 }, { opacity: 1 }], { d: 1, at: A.dock.at + A.dock.d - 1 });
  run.a(one(root, '.hm-logo-word'), [{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { d: A.word.d, at: A.word.at });
  run.a(one(root, '.hm-skip'), [{ opacity: 1 }, { opacity: 0 }], { d: A.skip.d, at: A.skip.at });
  const w = veil.getBoundingClientRect().width;
  run.a(veil, [{ transform: 'none' }, { transform: `translateX(${Math.ceil(w)}px)` }], { d: A.veil.d, at: A.veil.at, e: EIO });
  tiles.forEach((li, i) => {
    const at = A.tiles.at + i * A.tiles.step;
    const kf: Keyframe[] = i === 0 ? [{ transform: back(A.tiles.dist) }, { transform: 'none' }] : [{ transform: back(A.tiles.dist), opacity: 0 }, { transform: 'none', opacity: 1 }];
    run.a(li.firstElementChild, kf, { d: A.tiles.d, at });
  });
  const hero = tiles[0]?.firstElementChild;
  if (hero) {
    all(hero, PANEL).forEach((el, i) =>
      run.a(el, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { d: A.content.d, at: A.content.at + i * A.content.step }),
    );
  }
  run.a(one(root, '.hm-tick'), [{ transform: 'translateY(100%)' }, { transform: 'none' }], { d: A.ticker.d, at: A.ticker.at });
  return run.done();
}

/** A slow load: the veil has gone on its own; the panel, the other tiles and the band's text come in quickly. */
export function playLate(root: HTMLElement): Arrival | null {
  const tiles = all(root, '.hm-tiles > li');
  if (tiles.length === 0) return null;
  const L = INTRO.late;
  const run = new Run();
  const hero = tiles[0]?.firstElementChild;
  if (hero) {
    run.a(one(hero, '.hm-pan'), [{ transform: `translateY(${L.panel.rise}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { d: L.panel.d, at: L.panel.at });
    all(hero, PANEL).forEach((el, i) =>
      run.a(el, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { d: L.content.d, at: L.content.at + i * L.content.step }),
    );
  }
  tiles.slice(1).forEach((li, i) =>
    run.a(li.firstElementChild, [{ transform: back(L.tiles.dist), opacity: 0 }, { transform: 'none', opacity: 1 }], { d: L.tiles.d, at: L.tiles.at + i * L.tiles.step }),
  );
  run.a(one(root, '.hm-track'), [{ opacity: 0 }, { opacity: 1 }], { d: L.ticker.d, at: L.ticker.at });
  return run.done();
}
