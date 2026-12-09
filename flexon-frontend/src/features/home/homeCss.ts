/**
 * The FLEXON home's first screen on the web, in the FLEXON identity: the logo bar on the page, PLAY as a photo with
 * the green panel whose top steps down at the brand angle, BUILDS, EVENTS and VENUES as white cards with their photo,
 * icon, pattern and Enquire, and the sliding text on the lime band. One stylesheet, because it needs what React
 * Native styles cannot say (clip-path, masks, container queries, `:has`, hover media, keyframes); the home is drawn
 * with DOM elements and these `hm-` classes. Every colour, font, size and timing comes from `src/theme/tokens.ts`:
 * semantic colours as the theme's CSS variables (they flip with light and dark), the rest from `kitStyle`, `motion`
 * and `homeIntro`.
 */
import { breakpoints, broadcast, cubicBezier, fontFallbacks, fonts, kitStyle, motion, type SemanticColorName } from '@/theme';

import { PATTERNS, SYMBOL } from './brandSvg';
import { INTRO } from './introTiming';

const c = (name: SemanticColorName) => `rgb(var(--color-${name}))`;
const alpha = (name: SemanticColorName, a: number) => `rgb(var(--color-${name}) / ${a})`;
const family = (name: string, fallbacks: readonly string[]) => [name, ...fallbacks].map((f) => (/[\s_]/.test(f) ? `"${f}"` : f)).join(',');

const D = family(fonts.displayBlack, fontFallbacks.display);
const U = family(fonts.text, fontFallbacks.text);
const U6 = family(fonts.textSemibold, fontFallbacks.textStrong ?? fontFallbacks.text);
const U7 = family(fonts.textBold, fontFallbacks.textStrong ?? fontFallbacks.text);
const EO = cubicBezier('out');
const EIO = cubicBezier('inOut');
const DOWN = `cubic-bezier(${broadcast.gravity.down.join(',')})`;
const { press, fast } = motion.duration;
const SL = kitStyle.slant;
const PAT = kitStyle.pattern;
const MARK = INTRO.mark;
const REVEAL = INTRO.reveal;
const MD = `(min-width:${breakpoints.md}px)`;
/** Two columns: a laptop, or a tablet held wide. */
const WIDE = `(min-width:${breakpoints.lg}px),(min-width:${breakpoints.md}px) and (min-aspect-ratio:5/4)`;
const LOW = '(max-height:639px)';
const DARK = ':is(:root[data-theme="dark"] .hm)';
const AUTO_DARK = ':root:not([data-theme="light"]) .hm';
/** A slow load: the static page's veil sweeps off on its own time. */
const LATE = '.hm:is([data-phase="pending"],[data-phase="waiting"],[data-phase="late"])';
/** While the intro can run (or the static page waits for the script to decide). */
const RUN = ':is(html[data-fx-intro="pending"] .hm:not([data-phase="settled"]),.hm[data-phase="waiting"],.hm[data-phase="intro"],.hm[data-phase="late"])';

/** A business's pattern as a mask over the panel, fading in from the left (`from`). */
const pattern = (kind: keyof typeof PATTERNS, from = '35%') => {
  const p = PATTERNS[kind];
  return p.tile
    ? `-webkit-mask-image:${p.mask},linear-gradient(90deg,transparent ${from},black);mask-image:${p.mask},linear-gradient(90deg,transparent ${from},black);-webkit-mask-size:${p.tile[0]}px ${p.tile[1]}px,100% 100%;mask-size:${p.tile[0]}px ${p.tile[1]}px,100% 100%;-webkit-mask-composite:source-in;mask-composite:intersect`
    : `-webkit-mask:${p.mask} right center/contain no-repeat;mask:${p.mask} right center/contain no-repeat`;
};

// The intro's mark: the symbol's two bars as clip-paths over its box, in % of the symbol's view box.
const ANGLE = Math.atan(1 / SL);
const COS = Math.cos(ANGLE);
const SIN = Math.sin(ANGLE);
const VB = SYMBOL.viewBox.split(' ').map(Number) as [number, number, number, number];
const pc = (v: number, of: number) => Number(((v / of) * 100).toFixed(3));
const polygon = (d: string) => {
  const n = (d.match(/-?[\d.]+/g) ?? []).map(Number);
  const pts: string[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push(`${pc((n[i] ?? 0) - VB[0], VB[2])}% ${pc((n[i + 1] ?? 0) - VB[1], VB[3])}%`);
  return `polygon(${pts.join(',')})`;
};
const DOT = SYMBOL.dot;
export const MK = {
  w: VB[2],
  h: VB[3],
  upper: polygon(SYMBOL.upper),
  lower: polygon(SYMBOL.lower),
  box: { left: pc(1, VB[2]), top: pc(1, VB[3]), width: pc(VB[2] - 2, VB[2]), height: pc(VB[3] - 2, VB[3]) },
  dot: { left: pc(DOT.cx - DOT.r - VB[0], VB[2]), top: pc(DOT.cy - DOT.r - VB[1], VB[3]), size: pc(2 * DOT.r, VB[2]) },
  travel: { x: -pc(COS * MARK.travel, VB[2]), y: pc(SIN * MARK.travel, VB[3]) },
  fall: -pc(MARK.fall, 2 * DOT.r),
};
/** The brand angle's direction of travel (unit vector), for the arrival's slides. */
export const forward = { x: COS, y: -SIN };

export const homeCss = `
.hm{--g:12px;--gap:8px;--bar:60px;--tick:48px;--row:clamp(60px,12.8dvh,108px);--step:${kitStyle.step.phone}px;--sl:${SL};--gl:max(var(--g),env(safe-area-inset-left));--gr:max(var(--g),env(safe-area-inset-right));position:relative;display:flex;flex-direction:column;height:100vh;height:100dvh;overflow:hidden;background:${c('bg')};color:${c('text')};font:400 15px/1.5 ${U};-webkit-font-smoothing:antialiased}
.hm *,.hm *::before,.hm *::after{box-sizing:border-box}
:where(.hm) :is(h1,h2,p,ul){margin:0}
:where(.hm) button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:inherit;-webkit-tap-highlight-color:transparent}
:where(.hm) a{color:inherit;text-decoration:none;-webkit-tap-highlight-color:transparent}
.hm-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media ${LOW}{.hm{--bar:52px;--tick:44px;--gap:4px}}
@media ${MD}{.hm{--g:24px;--gap:12px;--bar:72px;--tick:52px;--row:clamp(76px,13.5dvh,164px)}}
@media ${WIDE}{.hm{--g:round(clamp(24px,2.8vw,40px),4px);--gap:round(clamp(10px,1vw,14px),4px);--bar:clamp(60px,9.4dvh,84px);--tick:56px;--step:${kitStyle.step.wide}px}}
@media ${WIDE} and ${LOW}{.hm{--tick:48px}}

.hm-bar{position:relative;z-index:2;flex:0 0 auto;height:calc(var(--bar) + env(safe-area-inset-top));padding-top:env(safe-area-inset-top)}
.hm-bar-in{height:100%;max-width:1680px;margin:0 auto;padding:0 var(--gr) 0 var(--gl);display:flex;align-items:center}
.hm-brand{display:flex;align-items:center;height:100%}
.hm-logo{display:block;height:calc(var(--bar) * .5);width:auto;overflow:visible}
.hm-ink{fill:${c('logo-ink')}}
.hm-lime{fill:${c('ball')}}

.hm-first{position:relative;flex:1 1 auto;min-height:0;width:100%;max-width:1680px;margin:0 auto;padding:0 var(--gr) var(--gap) var(--gl);display:flex;flex-direction:column}
.hm-tiles{list-style:none;margin:0;padding:0;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:var(--gap)}
.hm-tiles>li{display:flex;min-width:0;flex:0 0 var(--row);container:row/size}
.hm-tiles>li.hm-li-hero{flex:1 1 0;min-height:0;container:hero/size}

/* A tile: one link over the whole of it, named with its title, status, line and button (D-35). */
.hm-tile{position:relative;flex:1;min-width:0;display:flex;overflow:hidden;isolation:isolate;transition:transform ${press}ms ${EO}}
.hm-tile[data-act]:active{transform:scale(${motion.pressScale})}
.hm-act{position:absolute;inset:0;z-index:5;border-radius:inherit}
.hm-act:focus{outline:none}
.hm-act:focus-visible{box-shadow:none}
/* The ring (D-40's two tones) on a layer above the tile's photo and panel, which would paint over the tile's own (PM7-1). */
.hm-tile:has(.hm-act:focus-visible)::after{content:'';position:absolute;inset:0;z-index:6;pointer-events:none;box-shadow:inset 0 0 0 2px ${c('focus')},inset 0 0 0 4px ${c('focus-inner')}}
.hm-ph{position:relative;overflow:hidden;background:${c('sunken')}}
.hm-ph img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;object-position:var(--pos,50% 50%)}
.hm-tile--soon .hm-ph img{filter:grayscale(1)}
.hm-pat{position:absolute;pointer-events:none;background:${c('pat-ink')};opacity:${PAT.light}}
${DARK} .hm-pat{opacity:${PAT.dark}}
@media (prefers-color-scheme:dark){${AUTO_DARK} .hm-pat{opacity:${PAT.dark}}}
.hm-tile[data-key="play"] .hm-pat{${pattern('dots')}}
.hm-tile[data-key="builds"] .hm-pat{${pattern('stripes')}}
.hm-tile[data-key="events"] .hm-pat{${pattern('fmark')}}
.hm-tile[data-key="venues"] .hm-pat{${pattern('frag')}}

.hm-chip{display:inline-flex;align-items:center;gap:8px;height:28px;padding:0 12px;border-radius:999px;background:${c('chip-bg')};color:${c('chip-fg')};font:400 13px/1 ${U6};white-space:nowrap}
.hm-chip i{width:9px;height:9px;border-radius:50%;background:${c('live-dot')};flex:none}
.hm-pill{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 20px;border-radius:999px;border:1.5px solid transparent;font:400 15px/1 ${U6};letter-spacing:.01em;white-space:nowrap;transition:background-color ${fast}ms ${EO},color ${fast}ms ${EO}}
.hm-pill svg{width:19px;height:19px;flex:none}
.hm-name{display:flex;align-items:center;min-width:0;font-family:${D};font-weight:400;text-transform:uppercase;letter-spacing:0;white-space:nowrap}
.hm-name>span{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;padding-top:round(up,.06em,4px);margin-top:calc(-1 * round(up,.06em,4px))}
.hm-name>span:not(.hm-sr){padding-right:round(up,.04em,4px);margin-right:calc(-1 * round(up,.04em,4px))}
.hm-ico{flex:none;overflow:visible}
.hm-ico path{fill:none;stroke:${c('icon-ink')};stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.hm-ico circle{fill:${c('ball')}}

/* PLAY: the photo, then the green panel whose top steps down at the brand angle like the symbol's bar. */
.hm-tile--hero{flex-direction:column;background:${c('slab')};color:${c('on-slab')}}
.hm-tile--hero .hm-ph{flex:1 1 auto;min-height:0}
.hm-pan{position:relative;flex:0 0 auto;margin-top:calc(-1 * round(up,var(--step),4px));padding:round(calc(var(--step) * .55),4px) 16px 16px;background:${c('slab')};clip-path:polygon(0 0,52% 0,calc(52% + var(--step) * var(--sl)) var(--step),100% var(--step),100% 100%,0 100%)}
.hm-pan .hm-pat{inset:45% 0 0 38%;background:${c('ball')};opacity:${PAT.slab}}
.hm-pan .hm-chip{position:relative;background:${c('slab-2')};color:${c('live-ink-slab')}}
.hm-tile--hero .hm-name{position:relative;gap:round(.17em,4px);margin-top:12px;font-size:clamp(40px,min(19cqw,25cqh),72px);line-height:.82;color:${c('on-slab')}}
.hm-tile--hero .hm-name .hm-sym{height:.64em;width:auto;flex:none;overflow:visible}
.hm-tile--hero .hm-name .hm-ink{fill:${c('on-slab')}}
.hm-tile--hero .hm-line{position:relative;margin-top:12px;max-width:32ch;font-size:14.5px;line-height:1.4;color:${c('on-slab-muted')}}
.hm-tile--hero .hm-pill{position:relative;margin-top:16px;background:${c('ball')};color:${c('on-ball')}}
@media (hover:hover) and (pointer:fine){.hm-tile--hero[data-act]:hover .hm-pill{background:${c('ball-hi')}}}
@container hero (max-height:330px){.hm-tile--hero .hm-line{display:none}}
@container hero (max-height:250px){.hm-tile--hero .hm-name{margin-top:8px}.hm-tile--hero .hm-pill{margin-top:12px}.hm-pan{padding-bottom:12px}}

/* BUILDS, EVENTS, VENUES: a white card with a photo cut at the brand angle, the icon and name, the line, Enquire. */
.hm-tile--row{display:grid;grid-template-columns:min(100cqh,30cqw) 1fr;background:${c('surface')};box-shadow:${kitStyle.cardShadow.light}}
${DARK} .hm-tile--row{box-shadow:${kitStyle.cardShadow.dark}}
@media (prefers-color-scheme:dark){${AUTO_DARK} .hm-tile--row{box-shadow:${kitStyle.cardShadow.dark}}}
.hm-tile--row .hm-ph{clip-path:polygon(0 0,100% 0,calc(100% - 100cqh * var(--sl) * .18) 100%,0 100%)}
.hm-tile--row .hm-ph .hm-chip{position:absolute;left:6px;top:6px;z-index:1;height:24px;padding:0 8px;font-size:12px}
.hm-bd{position:relative;min-width:0;padding:8px 12px;display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto 1fr;column-gap:8px;row-gap:4px;align-content:center;align-items:center;overflow:hidden}
.hm-bd .hm-pat{inset:0}
.hm-tile--row .hm-name{position:relative;gap:8px;font-size:clamp(15px,5.6cqw,21px);line-height:1;color:${c('head')}}
.hm-tile--row .hm-ico{width:1.2em;height:1.2em}
.hm-tile--row .hm-line{position:relative;grid-column:1/3;align-self:start;font-size:13px;line-height:1.35;color:${c('muted')};display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.hm-tile--row .hm-pill{position:relative;padding:0 16px;font-size:14px;border-color:${c('primary')};color:${c('primary')}}
@media (hover:hover) and (pointer:fine){.hm-tile--row[data-act]:hover .hm-pill{background:${c('chip-bg')}}}
@container row (max-height:95px){.hm-tile--row .hm-line{display:none}.hm-bd{grid-template-rows:auto}}
@container row (max-width:349px){.hm-tile--row .hm-line{display:none}.hm-bd{grid-template-rows:auto}}
@container row (max-width:300px){.hm-tile--row .hm-pill{padding:0 12px;font-size:13px}.hm-bd{padding-left:8px;column-gap:4px}}

@media ${MD}{
.hm-pan{padding:round(calc(var(--step) * .55),4px) 24px 24px}
.hm-tile--hero .hm-name{font-size:clamp(48px,min(15cqw,24cqh),108px)}
.hm-tile--hero .hm-line{font-size:16px}
.hm-bd{padding:12px 20px 12px 24px;column-gap:16px;row-gap:8px}
.hm-tile--row .hm-name{font-size:clamp(18px,4.2cqw,30px);gap:12px}
.hm-tile--row .hm-line{font-size:14.5px}
.hm-tile--row .hm-pill{padding:0 20px;font-size:15px}
}

@media ${WIDE}{
.hm-tiles{display:grid;grid-template-columns:1.62fr 1fr;grid-template-rows:repeat(3,minmax(0,1fr))}
.hm-tiles>li{flex:none;min-height:0}
.hm-tiles>li.hm-li-hero{grid-row:1/4}
.hm-tile--hero{display:block}
.hm-tile--hero .hm-ph{position:absolute;inset:0}
.hm-pan{position:absolute;left:0;bottom:0;width:min(640px,74cqw);margin:0;padding:round(calc(var(--step) * .55),4px) round(clamp(24px,5cqw,36px),4px) round(clamp(20px,4cqh,34px),4px);clip-path:polygon(0 0,58% 0,calc(58% + var(--step) * var(--sl)) var(--step),100% var(--step),100% 100%,0 100%)}
.hm-pan .hm-pat{inset:55% 0 0 46%}
.hm-tile--hero .hm-name{margin-top:round(clamp(10px,2.4cqh,22px),4px);font-size:clamp(56px,min(calc((min(640px,74cqw) - 72px) / 4),17cqh),132px)}
.hm-tile--hero .hm-line{margin-top:round(clamp(8px,1.6cqh,14px),4px);font-size:clamp(14.5px,1.9cqh,16px);line-height:1.45;max-width:36ch}
.hm-tile--hero .hm-pill{margin-top:round(clamp(10px,2cqh,18px),4px)}
.hm-tile--row{grid-template-columns:max(0px,min(44cqw,110cqh,calc(100cqw - 240px))) 1fr}
.hm-bd{display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;padding:round(clamp(10px,7cqh,22px),4px) round(clamp(14px,4.5cqw,24px),4px)}
.hm-tile--row .hm-name{font-size:clamp(18px,min(5.6cqw,15cqh),30px)}
.hm-tile--row .hm-line{order:1;flex:1 0 auto;margin:8px 0 12px;font-size:13.5px;line-height:1.42;display:block;-webkit-line-clamp:none;overflow:visible}
.hm-tile--row .hm-pill{order:2}
}
@media ${WIDE} and (min-width:1600px) and (min-height:900px){.hm-tile--row .hm-name{font-size:clamp(18px,min(5.6cqw,15cqh),34px)}.hm-tile--row .hm-line{font-size:15.5px}.hm-tile--row .hm-pill{font-size:15px;padding:0 20px}}
@media ${WIDE}{
@container row (max-height:190px){.hm-bd .hm-line{display:none}}
@container hero (max-height:420px){.hm-tile--hero .hm-line{display:none}}
}

/* The sliding text on the lime band (D-33, D-35), with its Pause: the only thing that moves once the intro is over. */
.hm-tick{position:relative;z-index:2;flex:0 0 auto;height:calc(var(--tick) + env(safe-area-inset-bottom));padding:0 max(4px,env(safe-area-inset-right)) env(safe-area-inset-bottom) 0;display:flex;align-items:center;background:${c('ball')};color:${c('on-ball')};overflow:hidden}
.hm-tick-view{flex:1 1 auto;min-width:0;height:100%;overflow:hidden;display:flex;align-items:center;-webkit-mask-image:linear-gradient(90deg,transparent,black 14px,black calc(100% - 24px),transparent);mask-image:linear-gradient(90deg,transparent,black 14px,black calc(100% - 24px),transparent)}
.hm-tick-view:focus-visible{outline:3px solid ${c('on-ball')};outline-offset:-3px}
.hm-track{display:flex;align-items:center;white-space:nowrap;will-change:transform}
.hm-tick-list{display:flex;align-items:center;flex:none;list-style:none;margin:0;padding:0}
.hm-tick-list>li{display:inline-flex;align-items:center;gap:8px;padding-left:16px;font:400 14px/1 ${U}}
.hm-tick-list>li::after{content:"";width:9px;height:18px;margin-left:8px;background:${c('on-ball')};opacity:.55;clip-path:polygon(60% 0,100% 0,40% 100%,0 100%);flex:none}
.hm-tk{font-family:${U7}}
.hm-tk--live::before{content:"";display:inline-block;width:8px;height:8px;margin-right:7px;border-radius:50%;background:${c('on-ball')};vertical-align:1px}
.hm-tick-a{display:inline-flex;align-items:center;gap:8px;min-height:44px;text-decoration:underline;text-underline-offset:3px}
.hm-tick-a svg{width:15px;height:15px}
.hm-tick-a:focus-visible{outline:3px solid ${c('on-ball')};outline-offset:-3px;border-radius:4px}
.hm-pause{flex:none;width:44px;height:44px;margin-left:2px;border-radius:999px;display:grid;place-items:center;color:${c('on-ball')};transition:background-color ${fast}ms ${EO}}
.hm-pause svg{width:18px;height:18px}
@media (hover:hover) and (pointer:fine){.hm-pause:hover{background:${alpha('on-ball', 0.1)}}}
.hm-pause:focus-visible{outline:3px solid ${c('on-ball')};outline-offset:-3px}
@media ${MD}{.hm-tick-list>li{font-size:15px;padding-left:20px}.hm-tick-list>li::after{margin-left:12px}}

.hm-error{position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;padding:16px;background:${c('surface')};color:${c('text')}}
/* The error fits the tile at every width: it shrinks and its message wraps (PM6-2). */
.hm-error>*{width:100%;max-width:480px;min-width:0}
.hm-tile--empty{background:${c('sunken')}}
.hm-tile--empty.hm-tile--hero{background:${c('slab')}}
.hm-tile--empty .hm-ph{flex:1 1 auto}

/* The intro (D-36): the veil over the page, the mark on it, and Skip. Only while the intro runs. */
.hm-veil,.hm-mark,.hm-skip{display:none}
${RUN} .hm-veil{display:block;position:fixed;z-index:60;top:0;bottom:0;left:calc(-100dvh * var(--sl));width:calc(100vw + 100dvh * var(--sl));background:${c('bg')};clip-path:polygon(calc(100dvh * var(--sl)) 0,100% 0,100% 100%,0 100%)}
${RUN} .hm-mark{display:grid;place-items:center;position:fixed;inset:0;z-index:61;pointer-events:none}
${RUN} .hm-skip{display:inline-flex;align-items:center;position:fixed;z-index:62;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));min-height:44px;padding:0 18px;border-radius:999px;border:1.5px solid ${c('outline')};color:${c('text')};background:${c('bg')};font:400 14px/1 ${U6}}
.hm-skip:focus-visible{outline:3px solid ${c('focus')};outline-offset:2px}
.hm-mk{position:relative;width:clamp(104px,28vmin,188px);aspect-ratio:${MK.w}/${MK.h};margin-bottom:8vh}
.hm-mk-f{position:absolute;inset:0}
.hm-mk-fu{clip-path:${MK.upper}}
.hm-mk-fl{clip-path:${MK.lower}}
.hm-mk-f>i,.hm-mk-box{position:absolute;display:block}
.hm-mk-f>i{inset:0;background:${c('logo-ink')};will-change:transform}
.hm-mk-box{left:${MK.box.left}%;top:${MK.box.top}%;width:${MK.box.width}%;height:${MK.box.height}%}
.hm-mk-drop,.hm-mk-ring{position:absolute;left:${MK.dot.left}%;top:${MK.dot.top}%;width:${MK.dot.size}%;aspect-ratio:1}
.hm-mk-drop>i{position:absolute;inset:0;border-radius:50%;background:${c('ball')}}
.hm-mk-ring{border-radius:50%;border:2px solid ${c('ball')};opacity:0}
${RUN} .hm-mk-u{animation:hm-draw ${MARK.upper.d}ms ${EO} ${MARK.upper.at}ms both}
${RUN} .hm-mk-l{animation:hm-draw ${MARK.lower.d}ms ${EO} ${MARK.lower.at}ms both}
${RUN} .hm-mk-drop{animation:hm-drop ${MARK.drop.d}ms ${DOWN} ${MARK.drop.at}ms both}
${RUN} .hm-mk-drop>i{transform-origin:50% 100%;animation:hm-land ${MARK.land.d}ms ${EO} ${MARK.land.at}ms both}
${RUN} .hm-mk-ring{animation:hm-ring ${MARK.ring.d}ms ${EO} ${MARK.ring.at}ms forwards}
@keyframes hm-draw{from{transform:translate(${MK.travel.x}%,${MK.travel.y}%)}to{transform:none}}
@keyframes hm-drop{from{transform:translateY(${MK.fall}%);opacity:0}30%{opacity:1}to{transform:none;opacity:1}}
@keyframes hm-land{from{transform:none}35%{transform:scale(1.24,.76)}to{transform:none}}
@keyframes hm-ring{from{transform:scale(1);opacity:.9}to{transform:scale(2.6);opacity:0}}
/* Layers for what the arrival moves, made before it starts (not at its first frame), and only while it can run. */
${RUN} :is(.hm-veil,.hm-mk,.hm-tiles>li>.hm-tile,.hm-tick){will-change:transform}
/* A slow load: the veil and the mark on it sweep off on time, from the static page, and Skip goes with them. */
${LATE} .hm-veil,${LATE} .hm-mark{animation:hm-sweep ${REVEAL.d}ms ${EIO} ${REVEAL.at}ms both}
${LATE} .hm-skip{animation:hm-gone 1ms linear ${REVEAL.at + REVEAL.d}ms both}
@keyframes hm-sweep{to{transform:translateX(calc(100vw + 100dvh * var(--sl)))}}
@keyframes hm-gone{to{opacity:0;visibility:hidden}}
@media (prefers-reduced-motion:reduce){.hm-veil,.hm-mark,.hm-skip{display:none!important}}

@media (max-height:479px){.hm{height:auto;min-height:100vh;min-height:100dvh;overflow:visible}.hm-first{flex:none}.hm-tiles>li.hm-li-hero{flex:none;height:360px}}
`;
