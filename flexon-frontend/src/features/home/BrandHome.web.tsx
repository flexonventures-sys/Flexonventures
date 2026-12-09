/**
 * The FLEXON home's first screen on the web, in the FLEXON identity: the logo bar (no logins, D-31), PLAY big as a
 * photo with the green panel and "Open now", the other businesses as the organiser set them as white cards (each
 * opens its own view, D-35), and the organiser's sliding text on the lime band with its Pause. One screen that never
 * scrolls (D-35): the bar, the four tiles and the band fill the viewport at every size.
 *
 * The first pass (the static export and hydration) is the final layout: the bar, four tile slots and the band have
 * their sizes before any data is in, so nothing below moves when it arrives (CLS). The arrival plays once per visit
 * (`arrival.web.ts`): the mark draws on the veil, docks into the bar's logo, and the tiles slide in at the brand
 * angle. A tap, any key or Skip ends it; never under reduced motion. Afterwards only the band's crawl moves, and
 * Pause stops it.
 */
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';

import { useHome } from '@/api/hooks';
import { eco } from '@/copy/eco';
import { pillarHref } from '@/features/eco/EcoShell';
import { ErrorState } from '@/features/play/shared/ui';
import { broadcast, useReducedMotion } from '@/theme';

import { playArrival, playLate, type Arrival } from './arrival.web';
import { ICONS, LOGO, SYMBOL } from './brandSvg';
import { actionOf, chipOf, nameOf, tilesOf, type Business, type TickerItem } from './broadcast';
import { homeCss } from './homeCss';
import { INTRO } from './introTiming';
import { focusOf, shippedFocus, shippedPicture } from './shipped';
import { useTickerRead } from './useTicker';

type Phase = 'pending' | 'waiting' | 'intro' | 'late' | 'settled';

/** The visit's intro flag. Keep in step with the key in app/+html.tsx (it hides the first frame before the script). */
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
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** The mark's own drawing (CSS), without the slow-load sweep. */
const markDrawn = (root: HTMLElement | null) =>
  Promise.all(
    (root?.querySelector('.hm-mark')?.getAnimations({ subtree: true }) ?? [])
      .filter((an) => !(an instanceof CSSAnimation && an.animationName === 'hm-sweep'))
      .map((an) => an.finished.catch(() => undefined)),
  );
/** Whether the static page's veil has already started to sweep off on its own (a slow load). */
const sweptAlready = (root: HTMLElement | null) => {
  const an = root
    ?.querySelector('.hm-veil')
    ?.getAnimations()
    .find((a) => a instanceof CSSAnimation && a.animationName === 'hm-sweep');
  return Boolean(an && Number(an.currentTime ?? 0) >= INTRO.reveal.at - 20);
};
const running = (p: Phase) => p === 'waiting' || p === 'intro' || p === 'late';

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

function Logo() {
  return (
    <svg className="hm-logo" viewBox={LOGO.viewBox} aria-hidden="true" focusable="false">
      <g className="hm-logo-sym">
        {LOGO.symbol.map((d) => (
          <path key={d} className="hm-ink" d={d} />
        ))}
        <path className="hm-lime" d={LOGO.dot} />
      </g>
      <g className="hm-logo-word">
        {LOGO.word.map((d) => (
          <path key={d} className="hm-ink" d={d} />
        ))}
        {LOGO.ventures.map((d) => (
          <path key={d} className="hm-lime" d={d} />
        ))}
      </g>
    </svg>
  );
}

const BrandSymbol = () => (
  <svg className="hm-sym" viewBox={SYMBOL.viewBox} aria-hidden="true" focusable="false">
    <path className="hm-ink" d={SYMBOL.upper} />
    <path className="hm-ink" d={SYMBOL.lower} />
    <circle className="hm-lime" cx={SYMBOL.dot.cx} cy={SYMBOL.dot.cy} r={SYMBOL.dot.r} />
  </svg>
);

/** The intro's mark: the symbol's two bars slide in along the brand angle, the dot drops and lands. */
const Mark = () => (
  <div className="hm-mark" aria-hidden="true">
    <div className="hm-mk">
      <span className="hm-mk-box" />
      <span className="hm-mk-f hm-mk-fu">
        <i className="hm-mk-u" />
      </span>
      <span className="hm-mk-f hm-mk-fl">
        <i className="hm-mk-l" />
      </span>
      <span className="hm-mk-ring" />
      <span className="hm-mk-drop">
        <i />
      </span>
    </div>
  </div>
);

function Icon({ k }: { k: keyof typeof ICONS }) {
  const icon = ICONS[k];
  return (
    <svg className="hm-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {icon.strokes.map((d) => (
        <path key={d} d={d} />
      ))}
      <circle cx={icon.accent.cx} cy={icon.accent.cy} r={icon.accent.r} />
    </svg>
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

function Tile({ b, hero }: { b: Business; hero: boolean }) {
  const go = useGo();
  const { tag, word } = nameOf(b.title);
  const action = actionOf(b);
  // "Open now" and "Coming soon" only: an Enquire tile's button already says it (D-35).
  const chipText = chipOf(b.status);
  const label = eco.pillarLink(b.title, b.line, action, chipText);
  const soon = b.status === 'coming_soon';
  const picture = b.photo?.url ?? null;
  const href = pillarHref[b.key] as string;
  const focus = focusOf(b.key, picture);
  const chip = chipText ? (
    <span className={`hm-chip hm-chip--${b.status}`}>
      {b.status === 'active' ? <i aria-hidden="true" /> : null}
      {chipText}
    </span>
  ) : null;
  const name = (
    <h2 className="hm-name">
      {hero && tag ? <BrandSymbol /> : null}
      {hero || b.key === 'play' ? null : <Icon k={b.key} />}
      {tag ? <span className="hm-sr">{`${tag} `}</span> : null}
      <span>{word}</span>
    </h2>
  );
  const pill = soon ? null : (
    <span className="hm-pill" aria-hidden="true">
      {action}
      {hero ? <Arrow /> : null}
    </span>
  );
  return (
    <article
      className={`hm-tile hm-tile--${hero ? 'hero' : 'row'}${soon ? ' hm-tile--soon' : ''}`}
      data-key={b.key}
      data-act={soon ? undefined : ''}
      data-testid={`pillar-${b.key}`}
      style={focus ? ({ '--pos': focus } as CSSProperties) : undefined}
    >
      <div className="hm-ph">
        {picture ? <img src={picture} alt="" width={1024} height={768} decoding="async" fetchPriority={hero ? 'high' : undefined} /> : null}
        {hero ? null : chip}
      </div>
      {hero ? (
        <div className="hm-pan">
          <span className="hm-pat" aria-hidden="true" />
          {chip}
          {name}
          <p className="hm-line">{b.line}</p>
          {pill}
        </div>
      ) : (
        <div className="hm-bd">
          <span className="hm-pat" aria-hidden="true" />
          {name}
          {pill}
          <p className="hm-line">{b.line}</p>
        </div>
      )}
      {/* The whole tile is the target: one link over it, named with the title, status, line and action. PLAY opens
          /play; BUILDS, EVENTS and VENUES open their own views, where the details and the enquiry form are (D-35). */}
      {soon ? null : <a className="hm-act" href={href} aria-label={label} onClick={go(href)} />}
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
    <ul className="hm-tick-list" aria-hidden={hidden ? 'true' : undefined}>
      {items.map((x) => (
        <li key={x.key} className={x.kind === 'message' ? 'hm-tick-msg' : undefined}>
          {x.title ? <span className={`hm-tk hm-tk--${x.kind}`}>{x.title}</span> : null}
          {x.href ? (
            <a className="hm-tick-a" href={x.href} onClick={go(x.href)} tabIndex={hidden ? -1 : undefined} data-testid={hidden ? undefined : `ticker-link-${x.key}`}>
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
      className="hm-tick"
      aria-label={t.label}
      data-testid="home-ticker"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={(e) => setHold(e.target instanceof HTMLAnchorElement)}
      onBlur={() => setHold(false)}
    >
      <div className="hm-tick-view" tabIndex={calm ? 0 : undefined}>
        <div className="hm-track" ref={track}>
          {list(false)}
          {items.length ? list(true) : null}
        </div>
      </div>
      <button type="button" className="hm-pause" aria-label={paused ? t.playLabel : t.pauseLabel} onClick={onPause} data-testid="home-pause">
        <PauseIcon paused={paused} />
      </button>
    </section>
  );
}

export function BrandHome() {
  const home = useHome();
  const { items, pending } = useTickerRead();
  const forced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('pending');
  const [paused, setPaused] = useState(false);
  const [calm, setCalm] = useState(false);
  const arrival = useRef<Arrival | null>(null);
  const phaseNow = useRef<Phase>('pending');
  useLayoutEffect(() => {
    phaseNow.current = phase;
    if (phase === 'settled') clearPrePaint();
  }, [phase]);
  const swallowUntil = useRef(0);
  const data = home.data;

  // After the first pass: play the arrival this visit, or settle at once (reduced motion, already seen).
  const reducedAtStart = useRef(forced);
  useLayoutEffect(() => {
    const still = reducedAtStart.current || prefersReduced();
    setCalm(still);
    setPhase(still || seen() ? 'settled' : 'waiting');
  }, []);

  // Waiting: the mark draws while the businesses, the fonts and the tile pictures come in (the pictures at most
  // `waitForPictures` ms). A slow load whose veil has already swept off plays the short version.
  const failed = home.isError;
  useEffect(() => {
    if (phase !== 'waiting' || (!data && !failed)) return;
    let off = false;
    if (failed) {
      // Nothing to bring in: the error shows on the settled screen.
      void Promise.resolve().then(() => !off && setPhase('settled'));
      return () => {
        off = true;
      };
    }
    const pictures = Array.from(root.current?.querySelectorAll<HTMLImageElement>('.hm-tile[data-key] .hm-ph img') ?? []);
    const ready = Promise.all([document.fonts?.ready, ...pictures.map((img) => img.decode().catch(() => undefined))]);
    void Promise.all([markDrawn(root.current), Promise.race([ready, wait(INTRO.waitForPictures)])]).then(() => {
      if (off) return;
      markSeen();
      setPhase(sweptAlready(root.current) ? 'late' : 'intro');
    });
    return () => {
      off = true;
    };
  }, [phase, data, failed]);

  // The arrival, measured from the settled layout this commit draws, before the browser paints it.
  useLayoutEffect(() => {
    if ((phase !== 'intro' && phase !== 'late') || !root.current) return;
    const run = phase === 'intro' ? playArrival(root.current) : playLate(root.current);
    if (!run) {
      setPhase('settled');
      return;
    }
    arrival.current = run;
    let live = true;
    void run.finished.then(() => {
      if (live) setPhase('settled');
    });
    return () => {
      live = false;
      run.cleanup();
      arrival.current = null;
    };
  }, [phase]);

  // Tap or any key skips; the tap that skips does not also open a tile.
  const skipNow = useCallback(() => {
    if (!running(phaseNow.current)) return;
    markSeen();
    arrival.current?.skip();
    setPhase('settled');
  }, []);
  useEffect(() => {
    const skip = (e: Event) => {
      const p = phaseNow.current;
      // A new tap after the intro is a real tap, even if the one that skipped it never became a click.
      if (e.type === 'pointerdown') swallowUntil.current = running(p) ? Date.now() + 700 : 0;
      if (running(p)) skipNow();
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

  const settled = phase === 'settled';
  const still = calm || forced;
  const tiles = data ? tilesOf(data.businesses) : [];
  const firstPicture = shippedPicture('play');
  return (
    <div ref={root} className="hm" data-phase={phase} data-paused={paused ? '' : undefined} data-testid="home-broadcast">
      <style dangerouslySetInnerHTML={{ __html: homeCss }} />
      <header className="hm-bar">
        <div className="hm-bar-in">
          <h1 className="hm-brand">
            <Logo />
            <span className="hm-sr">{eco.home.ecosystem}</span>
          </h1>
        </div>
      </header>
      <section className="hm-first" aria-label={eco.home.businesses} aria-busy={data ? undefined : true} data-testid="pillars">
        <ul className="hm-tiles" data-testid="pillars-list">
          {[0, 1, 2, 3].map((i) => {
            const b = tiles[i];
            return (
              <li key={i} className={i === 0 ? 'hm-li-hero' : 'hm-li-row'}>
                {b ? (
                  <Tile b={b} hero={i === 0} />
                ) : (
                  <div className={`hm-tile hm-tile--${i === 0 ? 'hero' : 'row'} hm-tile--empty`} aria-hidden={home.isError ? undefined : 'true'}>
                    {i === 0 && firstPicture ? (
                      <div className="hm-ph" style={{ '--pos': shippedFocus('play') } as CSSProperties}>
                        <img src={firstPicture} alt="" width={1024} height={768} decoding="async" fetchPriority="high" />
                      </div>
                    ) : null}
                    {i === 0 && home.isError ? (
                      <div className="hm-error">
                        <ErrorState error={home.error} onRetry={() => void home.refetch()} testID="pillars-error" />
                      </div>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {items.length > 0 || (pending && !failed) ? (
        <Ticker items={items} paused={paused} calm={still} crawl={settled && !still} onPause={() => setPaused((p) => !p)} />
      ) : null}
      {settled ? null : (
        <>
          <div className="hm-veil" aria-hidden="true" />
          <Mark />
          <button type="button" className="hm-skip" data-testid="intro-skip" onClick={skipNow}>
            {eco.home.skipIntro}
          </button>
        </>
      )}
    </div>
  );
}
