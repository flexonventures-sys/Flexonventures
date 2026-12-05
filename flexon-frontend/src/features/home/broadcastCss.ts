/**
 * The FLEXON home's first screen on the web (D-33): the night match broadcast of
 * `docs/design/directions/home-v4/home-v4.html`, as one stylesheet. It needs what React Native styles cannot say
 * (clip-path plates, conic floodlight cones, masks, `:has`, hover media, keyframes), so the web home is drawn
 * with DOM elements and these `fx-` classes. Every colour, font, size and timing comes from `src/theme/tokens.ts`:
 * semantic colours as the theme's CSS variables (they flip with light and dark), the rest from `broadcast`,
 * `pillarArt` and `staticColors`.
 */
import { breakpoints, broadcast, cubicBezier, fontFallbacks, fonts, hexToRgb, motion, pillarArt, spacing, staticColors, type SemanticColorName } from '@/theme';

const c = (name: SemanticColorName) => `rgb(var(--color-${name}))`;
const ch = (hex: string) => hexToRgb(hex).join(' ');
const a = (hex: string, alpha: number) => `rgb(${ch(hex)} / ${alpha})`;
const family = (name: string, fallbacks: readonly string[]) => [name, ...fallbacks].map((f) => (/[\s_]/.test(f) ? `"${f}"` : f)).join(',');

const B = broadcast.colors;
const D = family(fonts.displayBlack, fontFallbacks.display);
const D7 = family(fonts.display, fontFallbacks.display);
const U = family(fonts.text, fontFallbacks.text);
const U6 = family(fonts.textSemibold, fontFallbacks.text);
const U7 = family(fonts.textBold, fontFallbacks.text);
const EO = cubicBezier('out');
const { press, fast, medium } = motion.duration;
const PRESS_SCALE = motion.pressScale;
const MD = `(min-width:${breakpoints.md}px)`;
const LG = `(min-width:${breakpoints.lg}px)`;
const PAPER = staticColors.paper;
const INK = staticColors.ink;
const shade = (alpha: number) => a(B.shade, alpha);
const flood = (alpha: number) => `rgb(var(--fx-flood) / ${alpha})`;
const cone = (x: string) =>
  `conic-gradient(from calc(180deg - var(--a)) at ${x} 0,${flood(0)} 0deg,${flood(0.28)} calc(var(--a)*.55),${flood(0.42)} var(--a),${flood(0.28)} calc(var(--a)*1.45),${flood(0)} calc(var(--a)*2))`;
const pillars = (Object.keys(pillarArt) as (keyof typeof pillarArt)[])
  .map((k) => `.fx-tile[data-key="${k}"]{--pc:${pillarArt[k].play};--pcs:${pillarArt[k].sur}}`)
  .join('');
/** While the intro waits for its pictures (or the static page waits for the script), what it brings in stays hidden. */
const WAIT = ':is(html[data-fx-intro="pending"] .fx,.fx[data-phase="waiting"])';
const DARK = ':is(:root[data-theme="dark"] .fx)';
/** D-35: the home is one screen. Below this height (a browser zoomed far in) it may scroll rather than cut anything. */
const SHORT = '(max-height:479px)';
/** Below about 700 px of height the tiles drop their one line, so the name and the button always show. */
const LOW = '(max-height:699px)';

export const broadcastCss = `
.fx{--fx-flood:${ch(B.flood)};--bar:${spacing.barHeight.base}px;--gut:12px;--gap:6px;--tick:44px;--gl:max(var(--gut),env(safe-area-inset-left));--gr:max(var(--gut),env(safe-area-inset-right));position:relative;display:flex;flex-direction:column;height:100vh;height:100dvh;overflow:hidden;background:${c('surface')};color:${c('text')};font:400 15px/1.5 ${U};-webkit-font-smoothing:antialiased}
${DARK}{background:${B.night}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .fx{background:${B.night}}}
.fx *,.fx *::before,.fx *::after,.fx-ia,.fx-ia *{box-sizing:border-box}
:where(.fx) :is(h1,h2,p,ul){margin:0}
:where(.fx) button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:inherit;-webkit-tap-highlight-color:transparent}
:where(.fx) a{color:inherit;text-decoration:none;-webkit-tap-highlight-color:transparent}
.fx-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

.fx-bar{position:relative;z-index:40;flex:0 0 auto;height:calc(var(--bar) + env(safe-area-inset-top));padding-top:env(safe-area-inset-top);background:${c('slab')};color:${c('on-slab')}}
.fx-bar-in{height:100%;max-width:1600px;margin:0 auto;padding:0 var(--gr) 0 var(--gl);display:flex;align-items:center}
.fx-brand{display:flex;align-items:center;gap:12px;font:400 27px/1 ${D}}
.fx-mk{display:flex;align-items:center;gap:9px;color:${c('on-slab')}}
.fx-ball{width:26px;height:26px;flex:0 0 26px}
.fx-ball>div,.fx-ball svg{width:100%!important;height:100%!important}
.fx-wm{position:relative;display:block;clip-path:inset(0 -.8em 0 -.8em);padding-top:.08em;margin-top:-.08em;font:400 27px/1 ${D};letter-spacing:.02em}
.fx-wmt{display:block}
.fx-bug{display:flex;align-items:center;height:24px;padding:0 14px 0 13px;background:${c('ball')};color:${c('on-ball')};font:400 14px/1 ${D7};letter-spacing:.12em;text-transform:uppercase;white-space:nowrap;clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%)}
.fx-bug>span{display:block;padding-top:1px}

.fx-sw{position:absolute;left:0;top:-.22em;bottom:-.22em;width:42%;overflow:hidden;pointer-events:none;opacity:0;-webkit-mask-image:linear-gradient(100deg,transparent 10%,black 46%,black 54%,transparent 90%);mask-image:linear-gradient(100deg,transparent 10%,black 46%,black 54%,transparent 90%)}
.fx-sw>span{position:absolute;left:0;top:.22em;white-space:nowrap;color:${B.hot};text-shadow:0 0 .03em ${B.hot},0 0 .12em ${a(B.hot, 0.85)},0 0 .4em ${c('ball')}}
.fx-wm .fx-sw>span{top:calc(.22em + .08em)}

.fx-first{position:relative;flex:1 1 auto;min-height:0;width:100%;max-width:1600px;margin:0 auto;padding:clamp(4px,1dvh,8px) var(--gr) 0 var(--gl);display:flex;flex-direction:column;gap:var(--gap)}
.fx-arena{position:absolute;inset:0;z-index:0;background:${B.arena};opacity:0;pointer-events:none}
.fx-tiles{position:relative;z-index:1;list-style:none;margin:0;padding:0;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:var(--gap)}
.fx-tiles>li{display:flex;min-width:0;flex:0 0 auto}
.fx-tiles>li.fx-li-hero{flex:1 1 0;min-height:0}

.fx-tile{position:relative;flex:1;min-width:0;display:flex;overflow:hidden;isolation:isolate;background:${B.tile};color:${PAPER};transition:transform ${press}ms ${EO};--a:17deg;--x1:50%;--x2:-400%;--x3:-400%}
${pillars}
.fx-media{position:absolute;inset:0;z-index:0;overflow:hidden;background:${B.tile}}
.fx-media img,.fx-media video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;object-position:var(--pos,50% 50%)}
.fx-media video{opacity:0;transition:opacity .6s ease}
.fx-media video.fx-on{opacity:1}
.fx-dark{position:absolute;inset:0;z-index:1;background:${B.arena};opacity:${broadcast.dark.lit};pointer-events:none}
.fx-rig{position:absolute;inset:0;z-index:2;pointer-events:none;opacity:.86;transition:opacity 220ms ease}
.fx-vig,.fx-haze,.fx-bloom,.fx-lamp,.fx-cones{position:absolute;inset:0;display:block}
.fx-vig{background:radial-gradient(ellipse 85% 80% at 50% 45%,transparent 55%,${a(B.arena, 0.5)} 100%)}
.fx-haze{background:radial-gradient(ellipse 80% 46% at 50% 6%,${flood(0.2)},transparent 72%)}
.fx-bloom{background:radial-gradient(ellipse 34% 20% at var(--bx,50%) var(--by,50%),${flood(0.26)},${flood(0.08)} 55%,transparent 75%)}
.fx-lamp:nth-of-type(1){--x:var(--x1)}.fx-lamp:nth-of-type(2){--x:var(--x2);--fd:13.7s}.fx-lamp:nth-of-type(3){--x:var(--x3);--fd:9.3s}
.fx-cones{background:${cone('var(--x1)')},${cone('var(--x2)')},${cone('var(--x3)')};-webkit-mask-image:linear-gradient(to bottom,black 0,rgba(0,0,0,.6) 40%,transparent 88%);mask-image:linear-gradient(to bottom,black 0,rgba(0,0,0,.6) 40%,transparent 88%);transform-origin:50% 0}
.fx-bulb{position:absolute;left:var(--x);top:4px;width:30px;height:7px;margin-left:-15px;border-radius:2px;background:${B.flood};box-shadow:0 0 4px 1px ${B.flood},0 0 18px 6px ${flood(0.7)},0 0 60px 22px ${flood(0.28)}}
.fx-bulb::after{content:"";position:absolute;left:50%;top:50%;width:220px;height:2px;margin:-1px 0 0 -110px;background:linear-gradient(90deg,transparent,${flood(0.55)},transparent)}
.fx-tile--empty .fx-dark{opacity:${broadcast.dark.unlit}}
.fx-tile--soon .fx-dark{opacity:${broadcast.dark.soon}}
.fx-tile--soon .fx-media img{filter:grayscale(1)}
.fx-tile--soon :is(.fx-cones,.fx-bloom,.fx-haze){opacity:0}
.fx-tile--soon .fx-bulb{background:${B.bulbOff};box-shadow:0 0 0 1px ${a(PAPER, 0.08)}}
.fx-tile--soon .fx-bulb::after{display:none}
.fx[data-phase="settled"]:not([data-paused]) .fx-tile:not(.fx-tile--soon) :is(.fx-lamp,.fx-cones){animation:fx-flick var(--fd,11s) linear infinite}
.fx-tile--svc{--fd:12.4s}
@keyframes fx-flick{0%,57%,64%,100%{opacity:1}58.5%{opacity:.72}60%{opacity:.96}61.5%{opacity:.8}}

.fx-chips{position:absolute;z-index:4;left:12px;right:12px;top:14px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;pointer-events:none}
.fx-body{position:relative;z-index:3;isolation:isolate;display:flex;flex-direction:column;min-width:0}
.fx-body::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(to bottom,var(--pc) 30%,color-mix(in srgb,var(--pc) 74%,var(--pcs)));clip-path:var(--clip)}
.fx-clip{position:absolute;inset:0;overflow:hidden;pointer-events:none;clip-path:var(--clip)}
.fx-fade{position:relative;z-index:3;flex:0 0 auto;pointer-events:none;background:${c('ball')}}
.fx-tile--hero,.fx-tile--svc{--cut:16px}
.fx-tile--hero .fx-body{--clip:polygon(0 0,100% var(--cut),100% 100%,0 100%)}
.fx-tile--hero .fx-fade{order:-1;height:calc(var(--cut) + 5px);margin-bottom:calc(var(--cut) * -1);clip-path:polygon(0 0,100% var(--cut),100% calc(var(--cut) + 5px),0 5px)}
.fx-tile--svc .fx-body{--clip:polygon(0 0,100% 0,calc(100% - var(--cut)) 100%,0 100%)}
.fx-tile--svc .fx-fade{order:0;width:calc(var(--cut) + 5px);margin-left:calc(var(--cut) * -1);clip-path:polygon(var(--cut) 0,calc(var(--cut) + 5px) 0,5px 100%,0 100%)}
.fx-streak{position:absolute;top:0;bottom:0;left:0;width:45%;pointer-events:none;opacity:0;background:linear-gradient(100deg,transparent,${a(PAPER, 0.16)} 45%,${a(PAPER, 0.22)} 50%,${a(PAPER, 0.16)} 55%,transparent)}
.fx-name{display:flex;font-weight:400}
.fx-tag{display:inline-flex;align-items:center;align-self:flex-start;height:20px;padding:1px 7px 0;background:${c('ball')};color:${c('on-ball')};font:400 14px/1 ${D7};letter-spacing:.14em}
.fx-nm{position:relative;display:block;width:max-content;max-width:100%;font:400 30px/.84 ${D};letter-spacing:-.005em;text-transform:uppercase;color:${PAPER}}
.fx-nm-m{display:block;overflow:hidden;padding:.08em 0 .03em;margin:-.08em 0 -.03em}
.fx-nl{display:inline-block}
.fx-line{color:${PAPER};font-size:13px;line-height:1.38;max-width:38ch}
.fx-act{position:absolute;inset:0;z-index:6;display:block;width:100%;height:100%}
.fx-act:focus-visible{outline:none}
.fx-tile:has(.fx-act:focus-visible){outline:3px solid ${c('focus')};outline-offset:3px}

.fx-chip{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border-radius:999px;font:400 12px/1 ${U7};white-space:nowrap;flex:0 0 auto;box-shadow:0 1px 3px ${shade(0.35)}}
.fx-chip i{width:7px;height:7px;border-radius:50%;background:currentColor;flex:0 0 7px}
.fx-chip--active{background:${c('ball')};color:${c('on-ball')}}
.fx-chip--enquire{background:${PAPER};color:${INK}}
.fx-chip--enquire i{background:var(--pc)}
.fx-chip--coming_soon{background:${shade(0.55)};color:${PAPER};box-shadow:inset 0 0 0 1.5px ${PAPER}}

.fx-pill{display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 18px 0 20px;border-radius:999px;background:${PAPER};color:${INK};font:400 15px/1 ${U6};white-space:nowrap;flex:0 0 auto;transition:background-color ${fast}ms ease}
.fx-pill svg{width:18px;height:18px;transition:transform ${medium}ms ${EO}}
@media (hover:hover) and (pointer:fine){
  .fx-tile[data-act]:hover .fx-pill{background:${c('ball')};color:${c('on-ball')}}
  .fx-tile[data-act]:hover .fx-pill svg{transform:translateX(3px)}
  .fx-tile[data-act]:hover .fx-rig{opacity:1}
}
.fx-tile[data-act]{cursor:pointer}
.fx-tile[data-act]:active{transform:scale(${PRESS_SCALE})}

.fx-tile--hero{flex-direction:column;justify-content:flex-end;--cut:14px;--x1:16%;--x2:50%;--x3:84%}
.fx-tile--hero .fx-body{padding:10px 16px 16px;gap:9px}
.fx-tile--hero .fx-row{display:flex;align-items:flex-end;justify-content:space-between;gap:10px 12px;flex-wrap:wrap}
.fx-tile--hero .fx-name{flex-direction:column;gap:5px}
.fx-tile--hero .fx-nm{font-size:clamp(52px,min(27vw,13dvh),124px)}
.fx-tile--hero .fx-line{font-size:14px;line-height:1.42;color:${c('on-court-muted')}}
.fx-tile--hero .fx-pill{position:absolute;right:14px;top:-26px;z-index:4;box-shadow:0 2px 10px ${shade(0.4)}}
.fx-tile--hero .fx-bloom{--bx:50%;--by:44%}

.fx-tile--svc{flex-direction:row;min-height:clamp(64px,13dvh,116px);--a:25deg;--x1:70%;--x2:91%}
.fx-tile--svc .fx-body{flex:0 0 60%;padding:10px 20px 12px 14px;gap:6px;justify-content:center}
.fx-tile--svc .fx-chips{left:auto;right:10px;top:10px}
.fx-tile--svc .fx-name{flex-direction:row;align-items:center;gap:7px;flex-wrap:wrap}
.fx-tile--svc .fx-tag{height:18px;font-size:12.5px;padding:1px 6px 0}
.fx-tile--svc .fx-nm{font-size:clamp(26px,8.5vw,32px);line-height:.9}
.fx-tile--svc .fx-pill{position:absolute;right:10px;bottom:10px;z-index:4;height:44px;padding:0 14px 0 16px;font-size:14px;box-shadow:0 1px 4px ${shade(0.3)}}
.fx-tile--svc .fx-bloom{--bx:80%;--by:62%}

.fx-error{position:absolute;inset:auto 0 0 0;z-index:7;padding:16px;background:${c('surface')}}

.fx-tick{position:relative;z-index:1;flex:0 0 auto;display:flex;align-items:stretch;height:calc(var(--tick) + 2px + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom);margin:0 calc(var(--gr) * -1) 0 calc(var(--gl) * -1);background:${c('slab')};color:${c('on-slab')};border-top:2px solid ${c('ball')}}
.fx-tick-tag{flex:0 0 auto;display:flex;align-items:center;padding:1px 22px 0 var(--gl);background:${c('ball')};color:${c('on-ball')};font:400 15px/1 ${D7};letter-spacing:.12em;text-transform:uppercase;white-space:nowrap;clip-path:polygon(0 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.fx-tick-view{flex:1;min-width:0;overflow:hidden;display:flex;align-items:center;-webkit-mask-image:linear-gradient(90deg,transparent,black 20px,black calc(100% - 20px),transparent);mask-image:linear-gradient(90deg,transparent,black 20px,black calc(100% - 20px),transparent)}
.fx-track{display:flex;flex:0 0 auto}
.fx-tick-list{display:flex;list-style:none;margin:0;padding:0;flex:0 0 auto}
.fx-tick-list li{display:flex;align-items:center;gap:9px;padding:0 14px;white-space:nowrap;font:400 13px/1 ${U6};color:${c('on-slab')}}
.fx-tick-list li::after{content:"";width:6px;height:6px;border-radius:50%;background:${c('ball')};margin-left:16px}
.fx-tk{display:inline-flex;align-items:center}
.fx-tk--event{color:${c('ball')};font:400 15px/1 ${D7};letter-spacing:.08em;text-transform:uppercase;padding-top:1px}
.fx-tick-msg{color:${c('on-slab')}}
.fx-tick-a{display:inline-flex;align-items:center;gap:6px;min-height:44px;color:${c('on-slab')};text-decoration:underline;text-decoration-color:${c('ball')};text-underline-offset:3px;text-decoration-thickness:2px}
.fx-tick-a svg{width:14px;height:14px;color:${c('ball')}}
.fx-tick-a:focus-visible{outline:3px solid ${c('ball')};outline-offset:-3px}
.fx-tk--live{height:20px;padding:0 7px;border-radius:999px;background:${c('live-slab')};color:${INK};font:400 11px/1 ${U7};letter-spacing:.06em}
.fx-pause{flex:0 0 auto;display:flex;align-items:center;justify-content:center;gap:8px;min-width:44px;height:100%;padding:0 var(--gr) 0 12px;border-left:1px solid ${c('slab-line')};color:${c('on-slab')};font:400 13px/1 ${U6}}
.fx-pause svg{width:16px;height:16px}
.fx-pause-t{display:none}
.fx-pause:focus-visible{outline:3px solid ${c('ball')};outline-offset:-3px}

.fx-skip{position:fixed;right:16px;bottom:16px;z-index:70;min-height:44px;padding:0 18px;border-radius:999px;background:${shade(0.55)};color:${PAPER};box-shadow:inset 0 0 0 1.5px ${a(PAPER, 0.7)};font:400 14px/1 ${U6}}
.fx-skip:focus-visible{outline:3px solid ${c('ball')};outline-offset:2px}

/* the intro's actors live on one fixed layer over the page */
.fx-ia{position:fixed;inset:0;z-index:60;pointer-events:none;overflow:hidden}
.fx-ia>*{position:absolute;left:0;top:0;will-change:transform,opacity}
.fx-ia .fx-y,.fx-ia .fx-sq{width:100%;height:100%}
.fx-ia .fx-sq{transform-origin:50% 100%}
.fx-ia .fx-sq>div,.fx-ia .fx-sq svg{width:100%!important;height:100%!important}
.fx-ia .fx-ghost{filter:blur(1px)}
.fx-ia-shadow{border-radius:50%;background:radial-gradient(closest-side,${shade(0.6)},${shade(0)})}
.fx-ia-ring{border-radius:50%;box-shadow:inset 0 0 0 3px ${c('ball')},0 0 14px ${c('ball')}}
.fx-ia-spot{border-radius:50%;background:radial-gradient(closest-side,${c('ball-hi')},rgb(var(--color-ball) / .25) 60%,rgb(var(--color-ball) / 0))}
.fx-ia-glow{border-radius:50%;background:radial-gradient(closest-side,rgb(var(--color-court) / .75),rgb(var(--color-court) / .25) 55%,rgb(var(--color-court) / 0))}
.fx-ia-g{transform-origin:0 0}
.fx-ia-cbug{transform-origin:0 50%}
.fx-ia-cbug .fx-bug{height:100%;font-size:inherit;padding:0 .9em 0 .85em;clip-path:polygon(.45em 0,100% 0,calc(100% - .45em) 100%,0 100%)}

${WAIT} :is(.fx-mk,.fx-bug,.fx-tick,.fx-body,.fx-fade,.fx-chips,.fx-pill){opacity:0}
${WAIT} .fx-dark{opacity:${broadcast.dark.unlit}}
${WAIT} :is(.fx-rig){opacity:0}
.fx:not([data-phase="settled"]) :is(.fx-lamp,.fx-cones){animation:none}

@media ${MD}{
  .fx{--gut:20px;--gap:8px}
  .fx-first{padding-top:clamp(6px,1.2dvh,12px)}
  .fx-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:minmax(0,1.25fr) minmax(0,1fr)}
  .fx-tiles>li.fx-li-hero{grid-column:1/-1;min-height:0}
  .fx-tile--hero .fx-nm{font-size:clamp(64px,min(17vw,15dvh),150px)}
  .fx-tile--hero .fx-pill{position:static;box-shadow:none}
  .fx-tile--svc{flex-direction:column;justify-content:flex-end;min-height:0;--cut:12px;--x1:30%;--x2:72%}
  .fx-tile--svc .fx-body{flex:0 0 auto;padding:12px 16px 16px;--clip:polygon(0 0,100% var(--cut),100% 100%,0 100%)}
  .fx-tile--svc .fx-fade{order:-1;width:auto;margin-left:0;height:calc(var(--cut) + 5px);margin-bottom:calc(var(--cut) * -1);clip-path:polygon(0 0,100% var(--cut),100% calc(var(--cut) + 5px),0 5px)}
  .fx-tile--svc .fx-chips{left:12px;right:auto;top:14px}
  .fx-tile--svc .fx-pill{top:12px;bottom:auto;width:44px;padding:0;justify-content:center;font-size:0;gap:0}
  .fx-tile--svc .fx-bloom{--bx:50%;--by:40%}
  .fx-tile--svc .fx-line{min-height:calc(3em * 1.38)}
  .fx-pause-t{display:inline}
}
@media ${LG}{
  .fx{--gut:28px;--bar:${spacing.barHeight.lg}px;--gap:10px;--tick:46px}
  .fx-ball{width:28px;height:28px;flex-basis:28px}
  .fx-wm{font-size:30px}
  .fx-bug{height:26px;font-size:15px}
  .fx-first{padding-top:clamp(8px,1.6dvh,14px)}
  .fx-tiles{grid-template-columns:minmax(0,1.32fr) minmax(0,1fr);grid-template-rows:repeat(3,minmax(0,1fr))}
  .fx-tiles>li.fx-li-hero{grid-column:1;grid-row:1/-1}
  .fx-chips{left:20px;right:20px;top:20px}
  .fx-chip{height:28px;font-size:13px;padding:0 12px}
  .fx-tile--hero{--cut:26px}
  .fx-tile--hero .fx-body{padding:16px 32px 30px;gap:14px}
  .fx-tile--hero .fx-name{gap:8px}
  .fx-tile--hero .fx-tag{height:26px;font-size:18px;padding:1px 9px 0}
  .fx-tile--hero .fx-nm{font-size:clamp(72px,min(16.5vw,28dvh),260px)}
  .fx-tile--hero .fx-line{font-size:18px;line-height:1.45}
  .fx-tile--hero .fx-pill{margin-bottom:8px;height:52px;font-size:16px;padding:0 22px 0 24px}
  .fx-tile--svc{flex-direction:row;justify-content:flex-start;--cut:34px;--x1:64%;--x2:88%}
  .fx-tile--svc .fx-fade{order:0;height:auto;margin-bottom:0;width:calc(var(--cut) + 6px);margin-left:calc(var(--cut) * -1);clip-path:polygon(var(--cut) 0,calc(var(--cut) + 6px) 0,6px 100%,0 100%)}
  .fx-tile--svc .fx-body{flex:0 0 52%;padding:20px 38px 20px 26px;gap:10px;justify-content:center;--clip:polygon(0 0,100% 0,calc(100% - var(--cut)) 100%,0 100%)}
  .fx-tile--svc .fx-chips{left:auto;right:20px;top:18px}
  .fx-tile--svc .fx-name{flex-direction:column;align-items:flex-start;gap:7px}
  .fx-tile--svc .fx-tag{height:20px;font-size:14px}
  .fx-tile--svc .fx-nm{font-size:clamp(34px,min(5vw,8dvh),76px)}
  .fx-tile--svc .fx-line{font-size:15px;line-height:1.45;min-height:0}
  .fx-tile--svc .fx-pill{top:auto;right:20px;bottom:20px;width:auto;height:44px;padding:0 16px 0 18px;font-size:15px;gap:8px}
  .fx-tile--svc .fx-bloom{--bx:76%;--by:58%}
  .fx-tick-list li{font-size:14px}
}
@media ${LOW}{
  .fx-line{display:none}
  .fx-tile--hero .fx-body{gap:6px}
}
/* A phone under about 780 px tall (a framed web app, a short phone): the three smaller tiles drop their line first, so PLAY keeps its picture. */
@media (max-width:${breakpoints.md - 1}px) and (max-height:779px){
  .fx-tile--svc .fx-line{display:none}
}
@media ${SHORT}{
  .fx{overflow-y:auto}
  .fx-first,.fx-tiles{flex:0 0 auto}
  .fx-tiles{min-height:420px}
  .fx-tiles>li.fx-li-hero{flex:0 0 auto;min-height:200px}
}

.fx[data-paused] :is(.fx-lamp,.fx-cones){animation:none}
@media (prefers-reduced-motion:reduce){
  .fx :is(.fx-lamp,.fx-cones){animation:none!important}
  .fx :is(.fx-tile,.fx-media img,.fx-media video,.fx-pill,.fx-pill svg,.fx-rig){transition:none!important}
  .fx-tile[data-act]:active{transform:none}
  .fx-tile[data-act]:hover .fx-pill svg{transform:none!important}
  .fx-tick-view{overflow-x:auto;-webkit-mask-image:none;mask-image:none}
  .fx-pause{display:none}
}
`;
