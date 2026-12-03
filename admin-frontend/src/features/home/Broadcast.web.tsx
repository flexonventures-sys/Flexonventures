/**
 * The FLEXON home's first screen on the web (D-33): a night match broadcast. The bar with the mark and its scorebug
 * strip (no logins, D-31), PLAY big with "Open now", the other businesses as the organiser set them (each opens its
 * own view, D-35), and the organiser's sliding text with its Pause. One screen that never scrolls (D-35): the bar,
 * the four tiles and the ticker fill the viewport at every size. Design: `docs/design/directions/home-v4/home-v4.html`
 * and its README.
 *
 * The first pass (the static export and hydration) is the final layout: the bar, four tile slots and the ticker
 * have their sizes before any data is in, so nothing below moves when it arrives (CLS). The "Serve" intro plays
 * once per visit (`intro.web.ts`), skippable by a tap, any key or the Skip control, never under reduced motion.
 * After it: the picture loops (on screen only, never under reduced motion or Save-Data), the ticker's crawl and
 * the floodlight flicker, all stopped by Pause.
 */
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';

import { useHome } from '@/api/hooks';
import { eco } from '@/copy/eco';
import { kit } from '@/copy/en';
import { pillarHref } from '@/features/eco/EcoShell';
import { ErrorState } from '@/features/play/shared/ui';
import { broadcast, useReducedMotion } from '@/theme';
import { Ball } from '@/ui';

import { actionOf, chipOf, nameOf, tilesOf, type Business, type TickerItem } from './broadcast';
import { broadcastCss } from './broadcastCss';
import { playIntro, sweep, type Intro } from './intro.web';
import { firstStill, playableSrc, shippedOf } from './loops.web';
import { useTicker } from './useTicker';


type Phase = 'pending' | 'waiting' | 'intro' | 'settled';

/** The visit's intro flag. Keep in step with INTRO_KEY in app/+html.tsx (it hides the first frame before the script). */
const INTRO_KEY = 'flexon/home-intro';
/** Also kept in memory, so a browser that refuses storage (a sandboxed frame) plays it once per load. */
let playedThisLoad = false;
function seen(): boolean {
  if (playedThisLoad) return true;
  try {
    return window.sessionStorage.getItem(INTRO_KEY) === '1';
  } catch {
    return false;
  }
}
function markSeen(): void {
  playedThisLoad = true;
  try {
    window.sessionStorage.setItem(INTRO_KEY, '1');
  } catch {
    // Storage refused: the in-memory flag holds for this load.
  }
}
const clearPrePaint = () => document.documentElement.removeAttribute('data-fx-intro');
const prefersReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const Arrow = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const PauseIcon = ({ paused }: { paused: boolean }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d={paused ? 'M4 2.3l9.5 5.7L4 13.7z' : 'M4 2.5h2.6v11H4zM9.4 2.5H12v11H9.4z'} fill="currentColor" />
  </svg>
);

/** A tile's 5-second picture loop: loaded only once it may play and is on screen, paused off screen. */
function Loop({ src, poster, play }: { src: string; poster: string; play: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [inView, setInView] = useState(false);
  const [shown, setShown] = useState(false);
  // Without IntersectionObserver the loop counts as on screen.
  const visible = typeof IntersectionObserver === 'undefined' || inView;
  useEffect(() => {
    const v = ref.current;
    if (!v || !play || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => setInView(entries.some((e) => e.isIntersecting)), { threshold: 0.2 });
    io.observe(v);
    return () => io.disconnect();
  }, [play]);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (play && visible) {
      if (!v.getAttribute('src')) {
        v.muted = true;
        v.src = playableSrc(src);
        v.load();
      }
      v.play().catch(() => undefined);
    } else if (!v.paused) v.pause();
  }, [play, visible, src]);
  return (
    <video
      ref={ref}
      className={shown ? 'fx-on' : undefined}
      muted
      playsInline
      loop
      preload="none"
      poster={poster}
      disablePictureInPicture
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setShown(true)}
      onError={() => setShown(false)}
    />
  );
}

/** A click that the web app handles itself (not a new tab or window): `router.push` instead of a page load. */
function useGo() {
  const router = useRouter();
  return (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    router.push(href as Href);
  };
}

function Tile({ b, hero, loops }: { b: Business; hero: boolean; loops: boolean }) {
  const go = useGo();
  const { tag, word } = nameOf(b.title);
  const action = actionOf(b);
  const label = eco.pillarLink(b.title, b.line, action);
  const soon = b.status === 'coming_soon';
  const picture = b.photo?.url ?? null;
  const shipped = soon ? null : shippedOf(b.key, picture);
  const href = pillarHref[b.key] as string;
  const name = (
    <>
      {tag ? <span className="fx-tag">{tag}</span> : null}
      {tag ? <span className="fx-sr"> </span> : null}
      <span className="fx-nm">
        <span className="fx-nm-m">
          {Array.from(word).map((ch, i) => (
            <span key={i} className="fx-nl">
              {ch}
            </span>
          ))}
        </span>
        <span className="fx-sw" aria-hidden="true">
          <span>{word}</span>
        </span>
      </span>
    </>
  );
  // The whole tile is the target: one link over it, named with the title, the line and the action. PLAY opens /play;
  // BUILDS, EVENTS and VENUES open their own views, where the details and the enquiry form are (D-35).
  const act = soon ? null : <a className="fx-act" href={href} aria-label={label} onClick={go(href)} />;
  const pill = soon ? null : (
    <span className="fx-pill" aria-hidden="true">
      {action}
      <Arrow />
    </span>
  );
  // "Open now" and "Coming soon" only: an Enquire tile's button already says it (D-35).
  const chip = chipOf(b.status);
  const chips = chip ? (
    <div className="fx-chips">
      <span className={`fx-chip fx-chip--${b.status}`}>
        <i aria-hidden="true" />
        {chip}
      </span>
    </div>
  ) : null;
  return (
    <article
      className={`fx-tile fx-tile--${hero ? 'hero' : 'svc'}${soon ? ' fx-tile--soon' : ''}`}
      data-key={b.key}
      data-act={soon ? undefined : ''}
      data-testid={`pillar-${b.key}`}
      style={shipped ? ({ '--pos': shipped.focus } as CSSProperties) : undefined}
    >
      <div className="fx-media">
        {picture ? <img src={picture} alt="" width={1024} height={768} decoding="async" fetchPriority={hero ? 'high' : undefined} /> : null}
        {shipped && picture ? <Loop src={shipped.loop} poster={picture} play={loops} /> : null}
      </div>
      <div className="fx-dark" aria-hidden="true" />
      <div className="fx-rig" aria-hidden="true">
        <i className="fx-vig" />
        <i className="fx-haze" />
        <i className="fx-bloom" />
        <i className="fx-cones" />
        {(hero ? [0, 1, 2] : [0, 1]).map((i) => (
          <span key={i} className="fx-lamp">
            <i className="fx-bulb" />
          </span>
        ))}
      </div>
      {chips}
      {hero ? (
        <>
          <div className="fx-fade" aria-hidden="true" />
          <div className="fx-body">
            <span className="fx-clip" aria-hidden="true">
              <i className="fx-streak" />
            </span>
            <div className="fx-row">
              <h2 className="fx-name">{name}</h2>
              {pill}
            </div>
            <p className="fx-line">{b.line}</p>
          </div>
        </>
      ) : (
        <>
          <div className="fx-body">
            <span className="fx-clip" aria-hidden="true">
              <i className="fx-streak" />
            </span>
            <h2 className="fx-name">{name}</h2>
            <p className="fx-line">{b.line}</p>
          </div>
          <div className="fx-fade" aria-hidden="true" />
          {pill}
        </>
      )}
      {act}
    </article>
  );
}

function Ticker({ items, paused, calm, crawl, onPause }: { items: TickerItem[]; paused: boolean; calm: boolean; crawl: boolean; onPause: () => void }) {
  const go = useGo();
  const track = useRef<HTMLDivElement>(null);
  // The crawl holds still under a mouse or while a link in it has the focus, so a message's link can be taken.
  const [hold, setHold] = useState(false);
  const anim = useRef<Animation | null>(null);
  const signature = items.map((i) => `${i.key}:${i.detail}`).join('|');
  useEffect(() => {
    const el = track.current;
    const list = el?.firstElementChild;
    if (!el || !list || !crawl) return;
    const w = list.getBoundingClientRect().width;
    if (!w) return;
    const an = el.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-w}px)` }], { duration: (w / broadcast.crawl) * 1000, iterations: Infinity, easing: 'linear' });
    anim.current = an;
    return () => {
      an.cancel();
      anim.current = null;
    };
  }, [crawl, signature]);
  useEffect(() => {
    if (paused || hold) anim.current?.pause();
    else anim.current?.play();
  }, [paused, hold, crawl, signature]);
  const list = (hidden: boolean) => (
    <ul className="fx-tick-list" aria-hidden={hidden ? 'true' : undefined}>
      {items.map((x) => (
        <li key={x.key} className={x.kind === 'message' ? 'fx-tick-msg' : undefined}>
          {x.title ? <span className={`fx-tk fx-tk--${x.kind}`}>{x.title}</span> : null}
          {x.href ? (
            <a className="fx-tick-a" href={x.href} onClick={go(x.href)} tabIndex={hidden ? -1 : undefined} data-testid={hidden ? undefined : `ticker-link-${x.key}`}>
              {x.detail}
              <Arrow />
            </a>
          ) : (
            <span>{x.detail}</span>
          )}
        </li>
      ))}
    </ul>
  );
  const t = eco.home.ticker;
  return (
    <section
      className="fx-tick"
      aria-label={t.label}
      data-testid="home-ticker"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={(e) => setHold(e.target instanceof HTMLAnchorElement)}
      onBlur={() => setHold(false)}
    >
      <span className="fx-tick-tag" aria-hidden="true">
        {t.tag}
      </span>
      <div className="fx-tick-view" tabIndex={calm ? 0 : undefined}>
        <div className="fx-track" ref={track}>
          {list(false)}
          {items.length ? list(true) : null}
        </div>
      </div>
      <button type="button" className="fx-pause" aria-label={paused ? t.playLabel : t.pauseLabel} onClick={onPause} data-testid="home-pause">
        <PauseIcon paused={paused} />
        <span className="fx-pause-t" aria-hidden="true">
          {paused ? t.play : t.pause}
        </span>
      </button>
    </section>
  );
}

export function Broadcast() {
  const home = useHome();
  const items = useTicker();
  const forced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('pending');
  const [paused, setPaused] = useState(false);
  const [calm, setCalm] = useState(false);
  const [lean, setLean] = useState(false);
  const intro = useRef<Intro | null>(null);
  const phaseNow = useRef<Phase>('pending');
  useLayoutEffect(() => {
    phaseNow.current = phase;
  }, [phase]);
  const swallowUntil = useRef(0);
  const data = home.data;

  // After the first pass: play the intro this visit, or settle at once (reduced motion, already seen).
  const reducedAtStart = useRef(forced);
  useLayoutEffect(() => {
    const still = reducedAtStart.current || prefersReduced();
    setCalm(still);
    setLean(saveData());
    if (still || seen()) {
      clearPrePaint();
      setPhase('settled');
    } else setPhase('waiting');
  }, []);

  // Waiting: the businesses, the fonts and the tile pictures (at most 900 ms after the data), so every tile has its
  // picture when its lights come on.
  const failed = home.isError;
  useEffect(() => {
    if (phase !== 'waiting' || (!data && !failed)) return;
    let off = false;
    const pictures = Array.from(root.current?.querySelectorAll<HTMLImageElement>('.fx-media img') ?? []);
    const ready = Promise.all([document.fonts?.ready, ...pictures.map((img) => img.decode().catch(() => undefined))]);
    void Promise.race([ready, wait(900)]).then(() => {
      if (off) return;
      if (failed) {
        // Nothing to light: the error shows on the settled screen.
        clearPrePaint();
        setPhase('settled');
        return;
      }
      markSeen();
      setPhase('intro');
    });
    return () => {
      off = true;
    };
  }, [phase, data, failed]);

  // The intro, measured from the settled layout this commit draws, before the browser paints it.
  useLayoutEffect(() => {
    if (phase !== 'intro' || !root.current) return;
    clearPrePaint();
    const run = playIntro(root.current);
    if (!run) {
      setPhase('settled');
      return;
    }
    intro.current = run;
    let live = true;
    void run.finished.then(() => {
      if (live) setPhase('settled');
    });
    return () => {
      live = false;
      run.cleanup();
      intro.current = null;
    };
  }, [phase]);

  // Tap or any key skips; the tap that skips does not also open a tile.
  const skipNow = useCallback(() => {
    const p = phaseNow.current;
    if (p !== 'waiting' && p !== 'intro') return;
    if (intro.current) intro.current.skip();
    else {
      markSeen();
      clearPrePaint();
      setPhase('settled');
    }
  }, []);
  useEffect(() => {
    const skip = (e: Event) => {
      const p = phaseNow.current;
      // A new tap after the intro is a real tap, even if the one that skipped it never became a click.
      if (e.type === 'pointerdown') swallowUntil.current = p === 'waiting' || p === 'intro' ? Date.now() + 700 : 0;
      if (p !== 'waiting' && p !== 'intro') return;
      skipNow();
    };
    const swallow = (e: globalThis.MouseEvent) => {
      if (Date.now() >= swallowUntil.current) return;
      swallowUntil.current = 0;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('pointerdown', skip, true);
    document.addEventListener('keydown', skip, true);
    document.addEventListener('click', swallow, true);
    return () => {
      document.removeEventListener('pointerdown', skip, true);
      document.removeEventListener('keydown', skip, true);
      document.removeEventListener('click', swallow, true);
    };
  }, [skipNow]);

  // Hover (mouse only): the name catches the light once.
  const sweeping = useRef(new WeakSet<Element>());
  const onOver = (e: PointerEvent<HTMLUListElement>) => {
    if (e.pointerType !== 'mouse' || phase !== 'settled' || calm || paused) return;
    const tile = (e.target as Element).closest('.fx-tile[data-act]');
    if (!tile || (e.relatedTarget instanceof Node && tile.contains(e.relatedTarget))) return;
    const nm = tile.querySelector<HTMLElement>('.fx-nm');
    if (!nm || sweeping.current.has(nm)) return;
    const anims: Animation[] = [];
    sweep({ a: (el, kf, o) => el && anims.push(el.animate(kf, { duration: o.d, delay: o.at ?? 0, easing: o.e, fill: o.fill ?? 'none' })) }, nm, 0, 520);
    sweeping.current.add(nm);
    void Promise.all(anims.map((an) => an.finished)).finally(() => sweeping.current.delete(nm));
  };

  const settled = phase === 'settled';
  const still = calm || forced;
  const tiles = data ? tilesOf(data.businesses) : [];
  const slots = [0, 1, 2, 3];
  const still0 = firstStill();
  const loops = settled && !paused && !still && !lean;
  return (
    <div ref={root} className="fx" data-phase={phase} data-paused={paused ? '' : undefined} data-testid="home-broadcast">
      <style dangerouslySetInnerHTML={{ __html: broadcastCss }} />
      <header className="fx-bar">
        <div className="fx-bar-in">
          <h1 className="fx-brand">
            <span className="fx-mk">
              <span className="fx-ball">
                <Ball size={26} />
              </span>
              <span className="fx-wm">
                <span className="fx-wmt">{kit.brand.flexon}</span>
                <span className="fx-sw" aria-hidden="true">
                  <span>{kit.brand.flexon}</span>
                </span>
              </span>
            </span>
            <span className="fx-sr">, </span>
            <span className="fx-bug">
              <span>{eco.home.tagline}</span>
            </span>
          </h1>
        </div>
      </header>
      <section className="fx-first" aria-label={eco.home.businesses} aria-busy={data ? undefined : true} data-testid="pillars">
        <div className="fx-arena" aria-hidden="true" />
        <ul className="fx-tiles" data-testid="pillars-list" onPointerOver={onOver}>
          {slots.map((i) => {
            const b = tiles[i];
            return (
              <li key={i} className={i === 0 ? 'fx-li-hero' : undefined}>
                {b ? (
                  <Tile b={b} hero={i === 0} loops={loops} />
                ) : (
                  <div className={`fx-tile fx-tile--${i === 0 ? 'hero' : 'svc'} fx-tile--empty`} aria-hidden={home.isError ? undefined : 'true'}>
                    {i === 0 && still0 ? (
                      <div className="fx-media">
                        <img src={still0} alt="" width={1024} height={768} decoding="async" fetchPriority="high" />
                      </div>
                    ) : null}
                    <div className="fx-dark" />
                    {i === 0 && home.isError ? (
                      <div className="fx-error">
                        <ErrorState error={home.error} onRetry={() => void home.refetch()} testID="pillars-error" />
                      </div>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <Ticker items={items} paused={paused} calm={still} crawl={settled && !still} onPause={() => setPaused((p) => !p)} />
      </section>
      {phase === 'waiting' || phase === 'intro' ? (
        <button type="button" className="fx-skip" data-testid="intro-skip" onClick={skipNow}>
          {eco.home.skipIntro}
        </button>
      ) : null}
    </div>
  );
}
