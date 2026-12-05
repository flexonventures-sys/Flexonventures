#!/usr/bin/env node
/**
 * capture-prototype.mjs
 *
 * Screenshots every route and state of the clickable prototype in
 * reference/prototype/ so the production build has a complete visual reference.
 *
 * It ONLY drives a browser (Playwright + Chromium). It never imports or runs the
 * prototype's JavaScript in Node: the prototype is served as static files and the
 * browser executes it.
 *
 * Usage (from flexon-frontend/):
 *   node scripts/reference/capture-prototype.mjs                 serve + capture everything
 *   node scripts/reference/capture-prototype.mjs --base http://127.0.0.1:4310
 *                                                                use a server that is already running
 *                                                                (python -m http.server 4310 --directory reference/prototype)
 *   node scripts/reference/capture-prototype.mjs --only "enter-" capture states whose "view/slug" matches the regex
 *   node scripts/reference/capture-prototype.mjs --list          print the state table, capture nothing
 *   node scripts/reference/capture-prototype.mjs --index-only    rewrite INDEX.md from the table and the files on disk
 *   --out <dir>          output folder (default reference/screens)
 *   --concurrency <n>    parallel browser pages (default 4)
 *
 * Output: <out>/<view>/<slug>__<width>-<light|dark>.png and <out>/INDEX.md
 *
 * How each picture is taken
 *  - 3 viewports (390x844, 768x1024, 1440x900) x 2 colour schemes, deviceScaleFactor 1.
 *  - Dark mode in the prototype is `@media (prefers-color-scheme: dark)`, so the script
 *    switches Playwright's emulated colour scheme.
 *  - The prototype is opened with its own `?still=1` flag: no splash, no random live
 *    score ticker, so every run gives the same picture. The splash itself is captured
 *    with `?splash=1`, which pins it on screen.
 *  - mode "page": a full-page picture. The viewport is grown to the document height, so the
 *    fixed bottom tab bar sits once at the bottom of the picture instead of floating over
 *    the content in the middle.
 *  - mode "sheet" / "scorer" / "splash": these are fixed overlays, so the picture is the
 *    viewport. For a bottom sheet taller than 88% of the viewport (it would scroll inside),
 *    the viewport is grown just enough to show the whole sheet.
 *  - CSS animations are fast-forwarded to their end state; toasts that auto-dismiss after
 *    2.6 s are held on screen for the states that are about the toast and cleared otherwise.
 */
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PROTO = path.join(ROOT, 'reference', 'prototype');

const VIEWPORTS = [[390, 844], [768, 1024], [1440, 900]];
const SCHEMES = ['light', 'dark'];

/* ------------------------------------------------------------------ args */
const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : def; };
const flag = name => argv.includes(name);
const OUT = path.resolve(ROOT, arg('--out', 'reference/screens'));
const ONLY = arg('--only') ? new RegExp(arg('--only')) : null;
const CONCURRENCY = Math.max(1, +arg('--concurrency', 4));

/* ------------------------------------------------- static server (bytes only) */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };
function serve(dir) {
  // Sends files to the browser as bytes. Nothing from the prototype is evaluated in Node.
  const server = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(dir, path.normalize(p));
      if (!file.startsWith(dir)) { res.writeHead(403).end(); return; }
      const st = await fsp.stat(file).catch(() => null);
      if (st && st.isDirectory()) { res.writeHead(302, { Location: p + '/' }).end(); return; }
      if (!st) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(500).end(); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

/* --------------------------------------------------------------- helpers */
function helpers(page, base) {
  const tick = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 25)))));
  const loaded = async () => { await page.waitForSelector('#app', { state: 'attached' }); await page.evaluate(() => document.fonts.ready); await tick(); };
  const h = {
    page, tick,
    /** fresh load of the public / player view */
    async hub(hash, o = {}) { await page.goto(`${base}/hub/?still=1${o.splash ? '&splash=1' : ''}#${hash}`); await loaded(); },
    /** fresh load of the organiser view (shows the login gate until logged in) */
    async org(hash = '/today') { await page.goto(`${base}/organiser/?still=1#${hash}`); await loaded(); },
    async landing() { await page.goto(`${base}/index.html`); await page.evaluate(() => document.fonts.ready); },
    /** hash navigation inside the already loaded document (keeps in-memory state such as the login) */
    async go(hash) { await page.evaluate(x => { if (location.hash !== '#' + x) location.hash = x; }, hash); await tick(); },
    async click(sel, n = 0) { await page.locator(sel).nth(n).click(); await tick(); },
    async fill(sel, value) { await page.locator(sel).first().fill(value); await tick(); },
    /** type a value and leave the field, so `change` handlers run */
    async type(sel, value) { const l = page.locator(sel).first(); await l.fill(value); await l.blur(); await tick(); },
    async select(sel, value) { await page.locator(sel).first().selectOption(value); await tick(); },
    async otp(code) { const boxes = page.locator('[data-otp]'); for (let i = 0; i < code.length; i++) await boxes.nth(i).fill(code[i]); await tick(); },
    /** Organiser: "Send login code" -> "Paste code from message" -> "Log in" */
    async orgLogin(hash) {
      await h.org('/today');
      await h.click('[data-act=gsend]');
      await h.click('[data-act=fill-otp]');
      await h.click('[data-act=gin]');
      await page.waitForFunction(() => !document.body.classList.contains('locked'));
      if (hash) await h.go(hash);
    },
    /** Referee: "Referee" -> court chip -> any 4 digits -> "Start scoring" (the prototype accepts any PIN) */
    async refLogin(court = 1, pin = '2580') {
      await h.org('/today');
      await h.click('[data-act=gmode][data-v=ref]');
      if (court !== 1) await h.click(`[data-act=rcourt][data-v="${court}"]`);
      await h.otp(pin);
      await h.click('[data-act=rin]');
      await page.waitForSelector('.scorer');
    },
    /** Player: Log in tab -> Player -> Send code -> Paste code -> Log in */
    async playerLogin() {
      await h.hub('/me');
      await h.click('[data-act=role]');
      await h.click('[data-act=send]');
      await h.click('[data-act=fill-otp]');
      await h.click('[data-act=login]');
    },
    /** scorer: tap a half ("a" = top / first team, "b" = bottom / second team) */
    async tap(sides) { for (const s of sides) await h.click(`.half.${s}`); },
    async tapUntilDone(side) { for (let i = 0; i < 200 && !(await page.locator(`.half.${side}`).isDisabled()); i++) await h.click(`.half.${side}`); },
  };
  return h;
}

/** entry flow up to a step. 5.5 = Razorpay sheet open, 6 = confirmed ticket */
async function enterTo(h, id, step, o = {}) {
  await h.hub(`/enter/${id}`);
  if (step <= 1) return;
  await h.click('[data-act=next]');
  if (step === 2 && !o.fill) return;
  await h.fill('#f-n', 'Aarav Sen'); await h.fill('#f-p', '9830012345'); await h.fill('#f-e', 'aarav@example.com');
  if (step === 2) return;
  await h.click('[data-act=next]');                 // "Send code"
  if (step === 3) return;
  await h.click('[data-act=fill-otp]'); await h.click('[data-act=next]');   // "Verify"
  if (step === 4) return;
  await h.click('[data-act=next]');
  if (step === 5) return;
  await h.page.locator('#f-ok').check(); await h.click('[data-act=pay]');
  if (step === 5.5) return;
  await h.click('[data-act=paid]');                 // UPI row
}

/** new-tournament wizard up to a step */
async function wizardTo(h, step, o = {}) {
  const type = o.type || 'doubles';
  await h.orgLogin('/new');
  if (type !== 'doubles') await h.click(`label.opt:has(input[name=ty][value=${type}])`);
  if (step === 1) return;
  await h.click('[data-act=nnext]');
  if (step === 2 && !o.fill) return;
  await h.type('#n-n', 'Winter Open');
  if (step === 2) return;
  for (let s = 3; s <= step; s++) await h.click('[data-act=nnext]');
}

/** Diwali Doubles Bash: close entries -> draw -> schedule */
async function diwaliTo(h, stage, o = {}) {
  await h.orgLogin('/at/diwali?tab=overview');
  await h.click('[data-act=closeent]');
  if (stage === 'closed') return;
  await h.go('/at/diwali?tab=draw');
  if (stage === 'setup') return;
  if (o.groups) await h.click(`[data-act=groups][data-v="${o.groups}"]`);
  await h.click('[data-act=gendraw]');
  if (stage === 'generated') return;
  if (stage === 'edit' || stage === 'selected' || stage === 'swapped') {
    await h.click('[data-act=swapmode]');
    if (stage === 'edit') return;
    await h.page.locator('.gcard').nth(0).locator('.gi').nth(0).click(); await h.tick();
    if (stage === 'selected') return;
    await h.page.locator('.gcard').nth(1).locator('.gi').nth(0).click(); await h.tick();
    return;
  }
  await h.click('[data-act=confdraw]');             // jumps to the Schedule tab
  if (stage === 'confirmed') return;
  if (stage === 'published') await h.click('[data-act=pubsched]');
}

/* ---------------------------------------------------------------- states */
const STATES = [];
/**
 * view   landing | hub | organiser | referee
 * slug   file name stem
 * route  hash route the state lives on
 * state  what the picture shows
 * how    click path a person follows
 * run    async (h) => reach the state
 * o      { mode: 'page'|'sheet'|'scorer'|'splash', toast: true to keep the toast, text: string that must be on screen }
 */
const S = (view, slug, route, state, how, run, o = {}) => STATES.push({ view, slug, route, state, how, run, mode: 'page', ...o });
const sheet = { mode: 'sheet' }, scorer = { mode: 'scorer' };

/* ---- landing ---- */
S('landing', 'index', '/index.html', 'Role picker: Player, Admin / Organiser, Referee cards', 'Open the prototype root', h => h.landing(), { text: 'Pick a role' });

/* ---- hub: splash, home ---- */
S('hub', 'splash', 'hub/#/home', 'Splash (blue, ball, FLEXON VENTURES, progress bar). Shows for 1.7 s on every load, tap dismisses', 'Open the hub; pinned with ?splash=1', h => h.hub('/home', { splash: true }), { mode: 'splash' });
S('hub', 'home', 'hub/#/home', 'Home, logged out: hero, On court now rail, Tournaments, Champions, Top players', 'Open the hub, wait for the splash', h => h.hub('/home'), { text: 'On court now' });
S('hub', 'home--logged-in', 'hub/#/home', 'Home, logged in: only change is the last tab reads "Me"', 'Log in as a player, tap Home', async h => { await h.playerLogin(); await h.go('/home'); }, { text: 'On court now' });

/* ---- hub: matches ---- */
for (const [k, label, name] of [['live', 'live', 'Live (3)'], ['up', 'upcoming', 'Upcoming'], ['done', 'results', 'Results']])
  S('hub', `matches--${label}`, `hub/#/matches?s=${k}`, `Matches, ${name} segment`, `Matches tab${k === 'live' ? '' : ` → ${name}`}`, h => h.hub(`/matches?s=${k}`), { text: 'Matches' });

/* ---- hub: match centre ---- */
const MT = [['live', 'live', 'Live'], ['card', 'scorecard', 'Scorecard'], ['watch', 'watch', 'Watch']];
for (const [id, what] of [['m101', 'live doubles, side-out, game 2'], ['m103', 'live singles, rally scoring']])
  for (const [k, label, name] of MT)
    S('hub', `match-${id}--${label}`, `hub/#/match/${id}?tab=${k}`, `Match centre, ${what}: ${name} tab`, `Matches → Live → the Court ${id === 'm101' ? 1 : 3} match${k === 'live' ? '' : ` → ${name}`}`, h => h.hub(`/match/${id}?tab=${k}`), { text: 'Follow' });
S('hub', 'match-m102--live', 'hub/#/match/m102', 'Match centre, live doubles in game 1: Live tab', 'Matches → Live → the Court 2 match', h => h.hub('/match/m102'), { text: 'Follow' });
S('hub', 'match-m101--watch-playing', 'hub/#/match/m101?tab=watch', 'Watch tab after pressing play: play button hidden, a ball animates over the court art', 'Match m101 → Watch → tap the stream', async h => { await h.hub('/match/m101?tab=watch'); await h.click('.stream'); });
S('hub', 'match-m101--following-toast', 'hub/#/match/m101', 'Live match after Follow: button reads "Following", toast confirms', 'Match m101 → Follow', async h => { await h.hub('/match/m101'); await h.click('[data-act=follow]'); }, { toast: true, text: 'Following' });
S('hub', 'match-m105', 'hub/#/match/m105', 'Match centre, upcoming doubles: dashes for the score, no tabs, "Starts at" message', 'Matches → Upcoming → the 1:15 PM Court 1 match', h => h.hub('/match/m105'), { text: 'Starts at' });
S('hub', 'match-m105--following', 'hub/#/match/m105', 'Upcoming match, followed (button state "Following")', 'Match m105 → Follow', async h => { await h.hub('/match/m105'); await h.click('[data-act=follow]'); }, { text: 'Following' });
S('hub', 'match-m107', 'hub/#/match/m107', 'Match centre, upcoming singles', 'Matches → Upcoming → the 2:00 PM Court 3 match', h => h.hub('/match/m107'), { text: 'Starts at' });
for (const [k, label, name] of MT)
  S('hub', `match-m091--${label}`, `hub/#/match/m091?tab=${k}`, `Match centre, completed doubles (3 games): ${name} tab`, `Matches → Results → the Court 1 result${k === 'live' ? '' : ` → ${name}`}`, h => h.hub(`/match/m091?tab=${k}`), { text: 'Result' });
S('hub', 'match-m093--scorecard', 'hub/#/match/m093?tab=card', 'Match centre, completed singles (1 game to 15): Scorecard tab', 'Matches → Results → the Court 3 result → Scorecard', h => h.hub('/match/m093?tab=card'), { text: 'Result' });

/* ---- hub: sports → pickleball → formats → tournaments list ---- */
S('hub', 'sports', 'hub/#/sports', 'Sports grid: Pickleball live, five sports "Coming soon"', 'Events tab', h => h.hub('/sports'), { text: 'Coming soon' });
S('hub', 'pickleball', 'hub/#/pickleball', 'Pickleball: Tournaments card, Practice mode "Coming soon"', 'Events → Pickleball', h => h.hub('/pickleball'), { text: 'Practice mode' });
S('hub', 'formats', 'hub/#/formats', 'Choose a format: Singles, Doubles, League, "See all tournaments"', 'Events → Pickleball → Tournaments', h => h.hub('/formats'), { text: 'Choose a format' });
for (const [s, sl, sn] of [['up', 'upcoming', 'Upcoming'], ['live', 'live', 'Live'], ['done', 'past', 'Past']])
  for (const [f, fl] of [['', 'all'], ['singles', 'singles'], ['doubles', 'doubles'], ['league', 'league']])
    S('hub', `tournaments--${sl}-${fl}`, `hub/#/tournaments?s=${s}${f ? `&f=${f}` : ''}`, `Tournaments list: ${sn} segment, ${fl === 'all' ? 'All' : fl} chip${(s === 'up' && f === 'singles') || (s !== 'up' && f === 'league') ? ' (empty state)' : ''}`,
      `Events → Pickleball → Tournaments → ${f ? fl[0].toUpperCase() + fl.slice(1) : 'See all tournaments'}${s === 'up' ? '' : ` → ${sn}`}`, h => h.hub(`/tournaments?s=${s}${f ? `&f=${f}` : ''}`));

/* ---- hub: tournament page ---- */
const TT = { overview: 'Overview', schedule: 'Schedule', table: 'Standings', bracket: 'Bracket', rules: 'Rules' };
const TLABEL = { table: 'standings' };
const TOURS = [['kol26', 'Kolkata Open (live)', 5], ['diwali', 'Diwali Doubles Bash (upcoming, entries open)', 3], ['league1', 'Flexon Team League (upcoming league, entries open)', 3], ['summer', 'Summer Slam (completed)', 5], ['inv25', 'Flexon Invitational (completed)', 5]];
for (const [id, name, n] of TOURS)
  for (const k of n === 5 ? ['overview', 'schedule', 'table', 'bracket', 'rules'] : ['overview', 'schedule', 'rules'])
    S('hub', `t-${id}--${TLABEL[k] || k}`, `hub/#/t/${id}?tab=${k}`, `Tournament page, ${name}: ${TT[k]} tab`, `Tournament tile → ${TT[k]}`, h => h.hub(`/t/${id}?tab=${k}`), { text: TT[k] });
S('hub', 't-diwali--follow-sheet', 'hub/#/t/diwali', 'Follow sheet: Whole tournament + one checkbox per category, Save', 'Diwali Doubles Bash → Follow tournament', async h => { await h.hub('/t/diwali'); await h.click('[data-act=followt]'); }, sheet);
S('hub', 't-diwali--follow-sheet-pick-error-toast', 'hub/#/t/diwali', 'Follow sheet with nothing ticked: toast "Pick at least one"', 'Follow tournament → untick Whole tournament → Save', async h => { await h.hub('/t/diwali'); await h.click('[data-act=followt]'); await h.page.locator('input[name=fc][value=all]').uncheck(); await h.click('[data-act=followt2]'); }, { ...sheet, toast: true });
S('hub', 't-diwali--following-toast', 'hub/#/t/diwali', 'Tournament followed: button reads "Following", toast "Alerts show under the bell"', 'Follow tournament → Save', async h => { await h.hub('/t/diwali'); await h.click('[data-act=followt]'); await h.click('[data-act=followt2]'); }, { toast: true, text: 'Following' });
S('hub', 't-diwali--follow-sheet-following', 'hub/#/t/diwali', 'Follow sheet reopened when already following: Unfollow + Save', 'Follow tournament → tick a category → Save → Following', async h => { await h.hub('/t/diwali'); await h.click('[data-act=followt]'); await h.page.locator('input[name=fc]').nth(1).check(); await h.click('[data-act=followt2]'); await h.click('[data-act=followt]'); }, { ...sheet, text: 'Unfollow' });
S('hub', 't-kol26--follow-sheet', 'hub/#/t/kol26', 'Follow sheet on the live tournament', 'Kolkata Open → Follow tournament', async h => { await h.hub('/t/kol26'); await h.click('[data-act=followt]'); }, sheet);

/* ---- hub: alerts ---- */
S('hub', 'alerts', 'hub/#/alerts', 'Alerts: 2 unread (ball-yellow icon), 1 read, bell badge 2', 'Bell in the app bar', h => h.hub('/alerts'), { text: 'Alerts' });
S('hub', 'alerts--one-read', 'hub/#/alerts', 'Alerts after opening one: 1 unread, badge 1', 'Bell → first alert → bell again', async h => { await h.hub('/alerts'); await h.click('[data-alert="1"]'); await h.go('/alerts'); }, { text: 'Alerts' });
S('hub', 'alerts--all-read', 'hub/#/alerts', 'Alerts all read: bell badge hidden', 'Bell → open both unread alerts → bell', async h => { await h.hub('/alerts'); await h.click('[data-alert="1"]'); await h.go('/alerts'); await h.click('[data-alert="2"]'); await h.go('/alerts'); }, { text: 'Alerts' });

/* ---- hub: entry flow ---- */
const EP = 'Diwali Doubles Bash → Enter';
S('hub', 'enter-diwali--step1-category', 'hub/#/enter/diwali', 'Entry step 1 of 5, Category: radio list with places taken and fee', EP, h => enterTo(h, 'diwali', 1), { text: 'Step 1 of 5' });
S('hub', 'enter-diwali--step2-details', 'hub/#/enter/diwali', 'Entry step 2, Your details: empty form', `${EP} → Continue`, h => enterTo(h, 'diwali', 2), { text: 'Step 2 of 5' });
S('hub', 'enter-diwali--step2-details-filled', 'hub/#/enter/diwali', 'Entry step 2 filled in, Female selected', `${EP} → Continue → fill the form`, async h => { await enterTo(h, 'diwali', 2, { fill: true }); await h.click('[data-act=ch]', 1); }, { text: 'Step 2 of 5' });
S('hub', 'enter-diwali--step3-verify', 'hub/#/enter/diwali', 'Entry step 3, Verify mobile: six empty code boxes', `${EP} → … → Send code`, h => enterTo(h, 'diwali', 3), { text: 'Step 3 of 5' });
S('hub', 'enter-diwali--step3-verify-error-toast', 'hub/#/enter/diwali', 'Entry step 3, Verify pressed with an incomplete code: toast "Enter all 6 digits"', `${EP} → … → Send code → Verify`, async h => { await enterTo(h, 'diwali', 3); await h.click('[data-act=next]'); }, { toast: true, text: 'Step 3 of 5' });
S('hub', 'enter-diwali--step3-verify-code-pasted', 'hub/#/enter/diwali', 'Entry step 3 with the code filled', `${EP} → … → Paste code from message`, async h => { await enterTo(h, 'diwali', 3); await h.click('[data-act=fill-otp]'); }, { text: 'Step 3 of 5' });
S('hub', 'enter-diwali--step4-partner', 'hub/#/enter/diwali', 'Entry step 4, Partner: name, mobile, "Find me a partner instead"', `${EP} → … → Verify`, h => enterTo(h, 'diwali', 4), { text: 'Step 4 of 5' });
S('hub', 'enter-diwali--step4-partner-find-me-one', 'hub/#/enter/diwali', 'Entry step 4 with "Find me a partner instead" ticked', `${EP} → … → tick Find me a partner`, async h => { await enterTo(h, 'diwali', 4); await h.page.locator('label.opt input[type=checkbox]').check(); }, { text: 'Step 4 of 5' });
S('hub', 'enter-diwali--step5-pay', 'hub/#/enter/diwali', 'Entry step 5, Pay: summary, rules checkbox, Razorpay note, Pay button', `${EP} → … → Continue`, h => enterTo(h, 'diwali', 5), { text: 'Step 5 of 5' });
S('hub', 'enter-diwali--step5-pay-accept-error-toast', 'hub/#/enter/diwali', 'Entry step 5, Pay pressed without accepting: toast "Tick the box to accept the rules"', `${EP} → … → Pay`, async h => { await enterTo(h, 'diwali', 5); await h.click('[data-act=pay]'); }, { toast: true, text: 'Step 5 of 5' });
S('hub', 'enter-diwali--step5-pay-accepted', 'hub/#/enter/diwali', 'Entry step 5 with the rules box ticked', `${EP} → … → tick the box`, async h => { await enterTo(h, 'diwali', 5); await h.page.locator('#f-ok').check(); }, { text: 'Step 5 of 5' });
S('hub', 'enter-diwali--step5-razorpay-sheet', 'hub/#/enter/diwali', 'Razorpay sheet: Flexon Ventures, amount, UPI / Card / Net banking rows', `${EP} → … → tick the box → Pay`, h => enterTo(h, 'diwali', 5.5), { ...sheet, text: 'Razorpay secure checkout' });
S('hub', 'enter-diwali--confirmed', 'hub/#/enter/diwali', 'Entry confirmed: tick, "You\'re in", ticket #FX-2471, Go to my entries', `${EP} → … → Pay → UPI`, h => enterTo(h, 'diwali', 6), { text: 'Entry confirmed' });
S('hub', 'enter-diwali--confirmed-toast', 'hub/#/enter/diwali', 'Entry confirmed with the "Payment successful" toast', `${EP} → … → Pay → UPI`, h => enterTo(h, 'diwali', 6), { toast: true, text: 'Entry confirmed' });
const EL = 'Flexon Team League → Enter';
S('hub', 'enter-league1--step1-category', 'hub/#/enter/league1', 'League entry step 1: single category "Teams of 8 players"', EL, h => enterTo(h, 'league1', 1), { text: 'Step 1 of 5' });
S('hub', 'enter-league1--step4-team', 'hub/#/enter/league1', 'League entry step 4, Team: team name and squad size (replaces Partner)', `${EL} → … → Verify`, h => enterTo(h, 'league1', 4), { text: 'Team name' });
S('hub', 'enter-league1--step5-pay', 'hub/#/enter/league1', 'League entry step 5, Pay ₹9,600', `${EL} → … → Continue`, h => enterTo(h, 'league1', 5), { text: 'Step 5 of 5' });
S('hub', 'enter-league1--step5-razorpay-sheet', 'hub/#/enter/league1', 'Razorpay sheet for the team fee', `${EL} → … → tick the box → Pay`, h => enterTo(h, 'league1', 5.5), sheet);
S('hub', 'enter-league1--confirmed', 'hub/#/enter/league1', 'League entry confirmed ticket', `${EL} → … → Pay → UPI`, h => enterTo(h, 'league1', 6), { text: 'Entry confirmed' });

/* ---- hub: players ---- */
S('hub', 'players', 'hub/#/players', 'Players list with search, sorted by win rate', 'Players tab', h => h.hub('/players'), { text: 'Players' });
S('hub', 'players--search-salt', 'hub/#/players', 'Players search filtered by area ("salt")', 'Players → type "salt"', async h => { await h.hub('/players'); await h.fill('#pq', 'salt'); }, { text: 'Salt Lake' });
S('hub', 'players--search-no-match', 'hub/#/players', 'Players search, empty state', 'Players → type "zzz"', async h => { await h.hub('/players'); await h.fill('#pq', 'zzz'); }, { text: 'No player matches' });
S('hub', 'p-as', 'hub/#/p/as', 'Player profile, on court now banner, stats, last 5, tournaments played', 'Players → Aarav Sen', h => h.hub('/p/as'), { text: 'On court now' });
S('hub', 'p-nb', 'hub/#/p/nb', 'Player profile, not playing, with a Champion row', 'Players → Neel Banerjee', h => h.hub('/p/nb'), { text: 'Champion' });

/* ---- hub: log in / me ---- */
const ML = 'Log in tab → Player';
S('hub', 'me--role-picker', 'hub/#/me', 'Log in, logged out: role picker (Player, Organiser or referee)', 'Log in tab', h => h.hub('/me'), { text: 'Choose who you are' });
S('hub', 'me--player-login-mobile', 'hub/#/me', 'Player log in, Mobile segment: number, send by WhatsApp or SMS', ML, async h => { await h.hub('/me'); await h.click('[data-act=role]'); }, { text: 'Player log in' });
S('hub', 'me--player-login-mobile-sms', 'hub/#/me', 'Player log in, Mobile with SMS selected', `${ML} → SMS`, async h => { await h.hub('/me'); await h.click('[data-act=role]'); await h.click('[data-act=ch]', 1); }, { text: 'Player log in' });
S('hub', 'me--player-login-email', 'hub/#/me', 'Player log in, Email segment', `${ML} → Email`, async h => { await h.hub('/me'); await h.click('[data-act=role]'); await h.click('[data-act=lmode][data-v=email]'); }, { text: 'Email' });
S('hub', 'me--player-login-code', 'hub/#/me', 'Player log in, code step: six empty boxes', `${ML} → Send code`, async h => { await h.hub('/me'); await h.click('[data-act=role]'); await h.click('[data-act=send]'); }, { text: 'Enter the 6-digit code' });
S('hub', 'me--player-login-code-error-toast', 'hub/#/me', 'Player log in, Log in pressed with an incomplete code: toast', `${ML} → Send code → Log in`, async h => { await h.hub('/me'); await h.click('[data-act=role]'); await h.click('[data-act=send]'); await h.click('[data-act=login]'); }, { toast: true });
S('hub', 'me--player-login-code-pasted', 'hub/#/me', 'Player log in, code filled', `${ML} → Send code → Paste code from message`, async h => { await h.hub('/me'); await h.click('[data-act=role]'); await h.click('[data-act=send]'); await h.click('[data-act=fill-otp]'); }, { text: 'Enter the 6-digit code' });
S('hub', 'me--logged-in-empty', 'hub/#/me', 'Me, logged in with nothing yet: profile row, empty My entries and Following, Log out', `${ML} → Send code → Paste code → Log in`, h => h.playerLogin(), { text: 'My entries' });
S('hub', 'me--logged-in-toast', 'hub/#/me', 'Me straight after logging in, with the "Logged in" toast', `${ML} → Send code → Paste code → Log in`, h => h.playerLogin(), { toast: true, text: 'My entries' });
S('hub', 'me--logged-in-with-entry-and-following', 'hub/#/me', 'Me with a confirmed entry and two followed matches (one live, one upcoming)', 'Complete the Diwali entry, follow m101 and m105, tap Me', async h => { await enterTo(h, 'diwali', 6); await h.go('/match/m101'); await h.click('[data-act=follow]'); await h.go('/match/m105'); await h.click('[data-act=follow]'); await h.go('/me'); }, { text: 'Confirmed' });

/* ---- organiser: login gate ---- */
S('organiser', 'login--organiser', 'organiser/#/today', 'Login gate, Organiser segment: work email, Send login code', 'Open the organiser view (any route while logged out)', h => h.org(), { text: 'Send login code' });
S('organiser', 'login--organiser-code', 'organiser/#/today', 'Login gate, Organiser code step: six empty boxes', 'Send login code', async h => { await h.org(); await h.click('[data-act=gsend]'); }, { text: 'Enter the 6-digit code' });
S('organiser', 'login--organiser-code-error-toast', 'organiser/#/today', 'Login gate, Log in pressed with an incomplete code: toast', 'Send login code → Log in', async h => { await h.org(); await h.click('[data-act=gsend]'); await h.click('[data-act=gin]'); }, { toast: true });
S('organiser', 'login--organiser-code-pasted', 'organiser/#/today', 'Login gate, code filled', 'Send login code → Paste code from message', async h => { await h.org(); await h.click('[data-act=gsend]'); await h.click('[data-act=fill-otp]'); }, { text: 'Enter the 6-digit code' });

/* ---- organiser: today + match control ---- */
S('organiser', 'today', 'organiser/#/today', 'Today: KPIs, courts rail (3 live, court 4 next), Later today', 'Log in as organiser', h => h.orgLogin(), { text: 'Later today' });
S('organiser', 'today--court4-live', 'organiser/#/today', 'Today after starting the court 4 match: 4 of 4 on court', 'Today → Start on Court 4 → close scoring → Today', async h => { await h.orgLogin(); await h.click('.cc [data-act=start]'); await h.go('/today'); }, { text: 'Later today' });
S('organiser', 'cm-m101', 'organiser/#/cm/m101', 'Match control, live match: scoreboard, status strip, Score / Move / Walkover', 'Today → Manage on Court 1', h => h.orgLogin('/cm/m101'), { text: 'Score this match' });
S('organiser', 'cm-m105', 'organiser/#/cm/m105', 'Match control, upcoming match: Start match and score / Move / Walkover', 'Today → Later today → the 1:15 PM match', h => h.orgLogin('/cm/m105'), { text: 'Start match and score' });
S('organiser', 'cm-m091', 'organiser/#/cm/m091', 'Match control, completed match: locked, Correct the result', 'Reached by URL only (no link from Today to a completed match)', h => h.orgLogin('/cm/m091'), { text: 'Correct the result' });
S('organiser', 'cm-m091--correct-toast', 'organiser/#/cm/m091', 'Correct the result: only a toast "Correction opened. Every change is logged."', 'cm/m091 → Correct the result', async h => { await h.orgLogin('/cm/m091'); await h.click('[data-act=toast]'); }, { toast: true });
S('organiser', 'cm-m105--move-sheet', 'organiser/#/cm/m105', 'Move match sheet: new time, court, lineup-window warning, Move and tell everyone', 'cm/m105 → Move match', async h => { await h.orgLogin('/cm/m105'); await h.click('[data-act=move]'); }, { ...sheet, text: 'Move and tell everyone' });
S('organiser', 'cm-m105--move-sheet-1pm-court3', 'organiser/#/cm/m105', 'Move match sheet with 1:00 PM and Court 3 picked: warning text recalculated', 'Move match → New time 1:00 PM → Court 3', async h => { await h.orgLogin('/cm/m105'); await h.click('[data-act=move]'); await h.select('#mv-t', '1:00 PM'); await h.select('#mv-c', 'Court 3'); }, { ...sheet, text: '12:30 to 1:00 PM' });
S('organiser', 'cm-m105--moved-toast', 'organiser/#/cm/m105', 'After moving: header shows the new time, toast "Moved. Everyone affected has been told."', 'Move match → Move and tell everyone', async h => { await h.orgLogin('/cm/m105'); await h.click('[data-act=move]'); await h.click('[data-act=moved]'); }, { toast: true, text: '3:00 PM' });
S('organiser', 'cm-m105--walkover-sheet', 'organiser/#/cm/m105', 'Award walkover sheet: pick the winning side', 'cm/m105 → Award walkover', async h => { await h.orgLogin('/cm/m105'); await h.click('[data-act=walkover]'); }, { ...sheet, text: 'Wins by walkover' });
S('organiser', 'cm-m105--walkover-recorded-toast', 'organiser/#/cm/m105', 'After a walkover: match completed 2–0 (11–0, 11–0), locked, toast', 'Award walkover → first team', async h => { await h.orgLogin('/cm/m105'); await h.click('[data-act=walkover]'); await h.click('[data-act=wo]'); }, { toast: true, text: 'Correct the result' });
S('organiser', 'cm-m104--live-just-started', 'organiser/#/cm/m104', 'Match control for a match just started from Today (live, 0–0)', 'Today → Start on Court 4 → close scoring', async h => { await h.orgLogin(); await h.click('.cc [data-act=start]'); await h.click('.scorer .xb'); }, { text: 'Score this match' });
S('organiser', 'cm-m103--result-confirmed-toast', 'organiser/#/cm/m103', 'Back on match control after confirming a result in the scorer: completed, toast "Result confirmed. Standings updated."', 'cm/m103 → Score this match → play to the end → Confirm result', async h => { await h.orgLogin('/score/m103'); await h.tapUntilDone('a'); await h.click('[data-act=lock]'); }, { toast: true, text: 'Correct the result' });
S('organiser', 'score-m101', 'organiser/#/score/m101', 'Scorer opened by the organiser (same screen as the referee; close returns to match control)', 'cm/m101 → Score this match', async h => { await h.orgLogin('/cm/m101'); await h.click('a.row[href="#/score/m101"]'); }, scorer);
S('organiser', 'score-m104--just-started', 'organiser/#/score/m104', 'Scorer for a match just started: 0–0–2', 'Today → Start on Court 4', async h => { await h.orgLogin(); await h.click('.cc [data-act=start]'); }, scorer);

/* ---- organiser: tournaments ---- */
for (const [k, label, name] of [['live', 'live', 'Live'], ['up', 'upcoming', 'Upcoming'], ['done', 'past', 'Past']])
  S('organiser', `tournaments--${label}`, `organiser/#/tournaments?s=${k}`, `Tournaments list, ${name} segment: tiles with step progress, New button`, `Tournaments tab${k === 'live' ? '' : ` → ${name}`}`, h => h.orgLogin(`/tournaments?s=${k}`), { text: 'Tournaments' });
const AT = { overview: 'Overview', reg: 'Registration', players: 'Players', draw: 'Draw', schedule: 'Schedule' };
const ATL = { reg: 'registration' };
for (const [id, name] of TOURS)
  for (const k of Object.keys(AT)) {
    const tabName = k === 'players' && id === 'league1' ? 'Teams' : AT[k];
    const label = k === 'players' && id === 'league1' ? 'teams' : ATL[k] || k;
    S('organiser', `at-${id}--${label}`, `organiser/#/at/${id}?tab=${k}`, `Tournament admin, ${name}: ${tabName} tab`, `Tournaments → tile → ${tabName}`, h => h.orgLogin(`/at/${id}?tab=${k}`), { text: tabName });
  }

/* registration tab extras */
const AR = 'Tournaments → Upcoming → Diwali Doubles Bash → Registration';
S('organiser', 'at-diwali--registration-preview-sheet', 'organiser/#/at/diwali?tab=reg', 'Entry form preview sheet (what a player sees)', `${AR} → Preview form`, async h => { await h.orgLogin('/at/diwali?tab=reg'); await h.click('[data-act=preview]'); }, { ...sheet, text: 'Entry form preview' });
S('organiser', 'at-diwali--registration-own-question-sheet', 'organiser/#/at/diwali?tab=reg', 'Your own question sheet: question, answer type', `${AR} → Add your own question`, async h => { await h.orgLogin('/at/diwali?tab=reg'); await h.click('[data-act=addq]'); }, { ...sheet, text: 'Your own question' });
S('organiser', 'at-diwali--registration-question-added', 'organiser/#/at/diwali?tab=reg', 'Registration tab with a second custom question added', `${AR} → Add your own question → type → Add question`, async h => { await h.orgLogin('/at/diwali?tab=reg'); await h.click('[data-act=addq]'); await h.fill('#q-t', 'Which club do you train at?'); await h.click('[data-act=addq2]'); }, { text: 'Which club do you train at?' });
S('organiser', 'at-diwali--registration-date-error', 'organiser/#/at/diwali?tab=reg', 'Registration tab, close date before open date: inline error', `${AR} → set Entries close to 20 Sep`, async h => { await h.orgLogin('/at/diwali?tab=reg'); await h.fill('input[data-chg=close]', '2026-09-20'); }, { text: 'Entries must close after they open.' });
S('organiser', 'at-diwali--registration-saved-toast', 'organiser/#/at/diwali?tab=reg', 'Registration tab after Save changes: toast only', `${AR} → Save changes`, async h => { await h.orgLogin('/at/diwali?tab=reg'); await h.click('[data-act=savereg]'); }, { toast: true });
/* players tab extras */
const AP = 'Tournaments → Upcoming → Diwali Doubles Bash → Players';
S('organiser', 'at-diwali--players-category-2', 'organiser/#/at/diwali?tab=players', 'Players tab, second category chip selected', `${AP} → Women's doubles 3.5`, async h => { await h.orgLogin('/at/diwali?tab=players'); await h.click('[data-act=pcat][data-i="1"]'); }, { text: '14 entries' });
S('organiser', 'at-diwali--players-add-entry-sheet', 'organiser/#/at/diwali?tab=players', 'Add an entry sheet: category, two players, Paid at the desk', `${AP} → Add entry`, async h => { await h.orgLogin('/at/diwali?tab=players'); await h.click('[data-act=addentry]'); }, { ...sheet, text: 'Add an entry' });
S('organiser', 'at-diwali--players-entry-added-toast', 'organiser/#/at/diwali?tab=players', 'Players tab after adding a desk entry: 19 entries, toast', `${AP} → Add entry → fill → Add entry`, async h => { await h.orgLogin('/at/diwali?tab=players'); await h.click('[data-act=addentry]'); await h.fill('#e-1', 'Sourav Ghosh'); await h.fill('#e-1m', '9830011122'); await h.fill('#e-2', 'Anik Dutta'); await h.fill('#e-2m', '9830033344'); await h.click('[data-act=addentry2]'); }, { toast: true, text: '19 entries' });
S('organiser', 'at-diwali--players-edit-entry-sheet', 'organiser/#/at/diwali?tab=players', 'Edit entry sheet: change partner, status', `${AP} → Edit on an entry`, async h => { await h.orgLogin('/at/diwali?tab=players'); await h.click('[data-act=pairing]'); }, { ...sheet, text: 'Edit entry' });
/* close entries → draw → schedule */
const AD = 'Tournaments → Upcoming → Diwali Doubles Bash';
S('organiser', 'at-diwali--overview-entries-closed-toast', 'organiser/#/at/diwali?tab=overview', 'Overview after Close entries: step 4 "Make the draw" is current with Open draw, toast', `${AD} → Close entries`, h => diwaliTo(h, 'closed'), { toast: true, text: 'Open draw' });
S('organiser', 'at-diwali--draw-setup', 'organiser/#/at/diwali?tab=draw', 'Draw tab once entries are closed: Groups, Go through, Generate draw', `${AD} → Close entries → Draw`, h => diwaliTo(h, 'setup'), { text: 'Generate draw' });
S('organiser', 'at-diwali--draw-generated', 'organiser/#/at/diwali?tab=draw', 'Draw generated, 2 groups: group cards, Generate again, Edit matchups, Confirm draw', `${AD} → Close entries → Draw → Generate draw`, h => diwaliTo(h, 'generated'), { text: 'Confirm draw' });
S('organiser', 'at-diwali--draw-generated-toast', 'organiser/#/at/diwali?tab=draw', 'Draw generated with the toast "Draw made. Seeds are spread across groups."', `${AD} → Close entries → Draw → Generate draw`, h => diwaliTo(h, 'generated'), { toast: true, text: 'Confirm draw' });
S('organiser', 'at-diwali--draw-generated-4-groups', 'organiser/#/at/diwali?tab=draw', 'Draw generated with 4 groups', `${AD} → Close entries → Draw → 4 groups → Generate draw`, h => diwaliTo(h, 'generated', { groups: 4 }), { text: 'Group D' });
S('organiser', 'at-diwali--draw-edit-matchups', 'organiser/#/at/diwali?tab=draw', 'Draw in edit-matchups mode: hint, entries become tappable, button reads "Done editing"', `… → Generate draw → Edit matchups`, h => diwaliTo(h, 'edit'), { text: 'Done editing' });
S('organiser', 'at-diwali--draw-edit-matchups-one-selected', 'organiser/#/at/diwali?tab=draw', 'Edit matchups with one entry selected', `… → Edit matchups → tap an entry`, h => diwaliTo(h, 'selected'), { text: 'Done editing' });
S('organiser', 'at-diwali--draw-edit-matchups-swapped-toast', 'organiser/#/at/diwali?tab=draw', 'Edit matchups after swapping two entries: toast "Swapped"', `… → Edit matchups → tap an entry → tap another`, h => diwaliTo(h, 'swapped'), { toast: true, text: 'Done editing' });
S('organiser', 'at-diwali--schedule-builder', 'organiser/#/at/diwali?tab=schedule', 'Schedule tab after confirming the draw: first match, match length, first 12 slots, Publish schedule', `… → Generate draw → Confirm draw`, h => diwaliTo(h, 'confirmed'), { text: 'Publish schedule' });
S('organiser', 'at-diwali--schedule-builder-toast', 'organiser/#/at/diwali?tab=schedule', 'Schedule builder with the toast "Draw confirmed. Next: the schedule."', `… → Generate draw → Confirm draw`, h => diwaliTo(h, 'confirmed'), { toast: true, text: 'Publish schedule' });
S('organiser', 'at-diwali--schedule-builder-10am-40min', 'organiser/#/at/diwali?tab=schedule', 'Schedule builder recalculated for a 10:00 AM start and 40-minute matches', `… → Confirm draw → First match 10:00 AM → Match length 40 minutes`, async h => { await diwaliTo(h, 'confirmed'); await h.select('#sch-s', '10:00'); await h.select('#sch-l', '40'); }, { text: 'Publish schedule' });
S('organiser', 'at-diwali--schedule-slot-move-toast', 'organiser/#/at/diwali?tab=schedule', 'Move on a draft slot: only a toast "Drag to another slot in the full schedule"', `… → Confirm draw → Move on a slot`, async h => { await diwaliTo(h, 'confirmed'); await h.click('.row.sch [data-act=toast]'); }, { toast: true });
S('organiser', 'at-diwali--draw-confirmed', 'organiser/#/at/diwali?tab=draw', 'Draw tab after confirming: "Draw confirmed" note, groups read-only', `… → Confirm draw → Draw`, async h => { await diwaliTo(h, 'confirmed'); await h.go('/at/diwali?tab=draw'); }, { text: 'Draw confirmed' });
S('organiser', 'at-diwali--schedule-published-toast', 'organiser/#/at/diwali?tab=schedule', 'Schedule published: button disabled "Schedule published", toast', `… → Confirm draw → Publish schedule`, h => diwaliTo(h, 'published'), { toast: true, text: 'Schedule published' });
S('organiser', 'at-diwali--overview-schedule-published', 'organiser/#/at/diwali?tab=overview', 'Overview once the schedule is published: five steps ticked, "Results published" current', `… → Publish schedule → Overview`, async h => { await diwaliTo(h, 'published'); await h.go('/at/diwali?tab=overview'); }, { text: 'Progress' });
S('organiser', 'at-kol26--schedule-move-sheet', 'organiser/#/at/kol26?tab=schedule', 'Move match sheet opened from the published schedule', 'Tournaments → Kolkata Open → Schedule → Move', async h => { await h.orgLogin('/at/kol26?tab=schedule'); await h.click('[data-act=move]'); }, { ...sheet, text: 'Move and tell everyone' });
/* league teams */
const AL = 'Tournaments → Upcoming → Flexon Team League → Teams';
S('organiser', 'at-league1--teams-assign-owner-sheet', 'organiser/#/at/league1?tab=players', 'Assign owner sheet: name, mobile, Assign and send invite', `${AL} → Assign owner`, async h => { await h.orgLogin('/at/league1?tab=players'); await h.click('[data-act=owner]'); }, { ...sheet, text: 'Assign and send invite' });
S('organiser', 'at-league1--teams-owner-assigned-toast', 'organiser/#/at/league1?tab=players', 'Teams after assigning an owner: row shows the owner and an Access switch, toast', `${AL} → Assign owner → fill → Assign and send invite`, async h => { await h.orgLogin('/at/league1?tab=players'); await h.click('[data-act=owner]'); await h.fill('#o-n', 'Riya Kapoor'); await h.fill('#o-m', '9830055512'); await h.click('[data-act=owner2]'); }, { toast: true, text: 'Owner Riya Kapoor' });
S('organiser', 'at-league1--teams-access-paused-toast', 'organiser/#/at/league1?tab=players', 'Teams with one owner\'s Access switch turned off: toast "Owner access paused"', `${AL} → Access switch on the first team`, async h => { await h.orgLogin('/at/league1?tab=players'); await h.click('label.sw'); }, { toast: true });
S('organiser', 'at-league1--teams-add-team-sheet', 'organiser/#/at/league1?tab=players', 'Add a team sheet', `${AL} → Add team`, async h => { await h.orgLogin('/at/league1?tab=players'); await h.click('[data-act=addteam]'); }, { ...sheet, text: 'Add a team' });
S('organiser', 'at-league1--teams-team-added', 'organiser/#/at/league1?tab=players', 'Teams after adding a team: new row with Assign owner', `${AL} → Add team → type → Add team`, async h => { await h.orgLogin('/at/league1?tab=players'); await h.click('[data-act=addteam]'); await h.fill('#tm-n', 'Rajarhat Rallies'); await h.click('[data-act=addteam2]'); }, { text: 'Rajarhat Rallies' });
S('organiser', 'at-league1--draw-generated', 'organiser/#/at/league1?tab=draw', 'League draw generated (1 group). The prototype lists doubles pairs here, not team names', 'Flexon Team League → Draw → Close entries now → Generate draw', async h => { await h.orgLogin('/at/league1?tab=draw'); await h.click('[data-act=closeent]'); await h.click('[data-act=gendraw]'); }, { text: 'Confirm draw' });

/* ---- organiser: new tournament wizard ---- */
const NW = 'Tournaments → New';
S('organiser', 'new--step1-type', 'organiser/#/new', 'Wizard step 1 of 6, Type: Singles, Doubles (selected), League', NW, h => wizardTo(h, 1), { text: 'Step 1 of 6' });
S('organiser', 'new--step1-type-league', 'organiser/#/new', 'Wizard step 1 with League selected', `${NW} → League`, h => wizardTo(h, 1, { type: 'league' }), { text: 'Step 1 of 6' });
S('organiser', 'new--step2-details', 'organiser/#/new', 'Wizard step 2, Details: name, dates, venue, courts', `${NW} → Continue`, h => wizardTo(h, 2), { text: 'Step 2 of 6' });
S('organiser', 'new--step2-details-name-error', 'organiser/#/new', 'Wizard step 2, Continue with no name: inline error', `${NW} → Continue → Continue`, async h => { await wizardTo(h, 2); await h.click('[data-act=nnext]'); }, { text: 'Give the tournament a name.' });
S('organiser', 'new--step2-details-filled', 'organiser/#/new', 'Wizard step 2 with the name typed', `${NW} → Continue → type a name`, h => wizardTo(h, 2, { fill: true }), { text: 'Step 2 of 6' });
S('organiser', 'new--step3-categories', 'organiser/#/new', 'Wizard step 3, Categories (doubles): three rows with max pairs and fee, Add a category', `${NW} → … → Continue`, h => wizardTo(h, 3), { text: 'Step 3 of 6' });
S('organiser', 'new--step3-categories-add-sheet', 'organiser/#/new', 'Add a category sheet', `${NW} → … → Add a category`, async h => { await wizardTo(h, 3); await h.click('[data-act=addcat]'); }, { ...sheet, text: 'Category name' });
S('organiser', 'new--step3-categories-added', 'organiser/#/new', 'Wizard step 3 with a fourth category added', `${NW} → … → Add a category → type → Add`, async h => { await wizardTo(h, 3); await h.click('[data-act=addcat]'); await h.fill('#c-n', "Men's doubles 4.0"); await h.click('[data-act=addcat2]'); }, { text: 'Step 3 of 6' });
S('organiser', 'new--step3-categories-none-error', 'organiser/#/new', 'Wizard step 3 with every category unticked: inline error', `${NW} → … → untick all → Continue`, async h => { await wizardTo(h, 3); for (let i = 0; i < 3; i++) await h.page.locator('input[data-chg=con]').nth(i).uncheck(); await h.click('[data-act=nnext]'); }, { text: 'Pick at least one category.' });
S('organiser', 'new--step3-categories-singles', 'organiser/#/new', 'Wizard step 3 for a singles tournament (max players)', `${NW} → Singles → … → Continue`, h => wizardTo(h, 3, { type: 'singles' }), { text: 'Max players' });
S('organiser', 'new--step3-categories-league', 'organiser/#/new', 'Wizard step 3 for a league: teams, fee per team, squad limits, matches in each tie', `${NW} → League → … → Continue`, h => wizardTo(h, 3, { type: 'league' }), { text: 'Matches in each tie' });
S('organiser', 'new--step4-format', 'organiser/#/new', 'Wizard step 4, Format and scoring: Groups then KO (groups and top-N shown), side-out, to 11, best of 3', `${NW} → … → Continue`, h => wizardTo(h, 4), { text: 'Step 4 of 6' });
S('organiser', 'new--step4-format-round-robin', 'organiser/#/new', 'Wizard step 4 with Round robin: the groups row is hidden', `${NW} → … → Round robin`, async h => { await wizardTo(h, 4); await h.click('[data-act=nstage][data-v=rr]'); }, { text: 'Step 4 of 6' });
S('organiser', 'new--step4-format-rally-15-bo1', 'organiser/#/new', 'Wizard step 4 with Knockout, Rally, to 15, best of 1', `${NW} → … → Knockout → Rally → 15 → 1`, async h => { await wizardTo(h, 4); await h.click('[data-act=nstage][data-v=ko]'); await h.click('[data-act=nscore][data-v=rally]'); await h.click('[data-act=nto][data-v="15"]'); await h.click('[data-act=nbo][data-v="1"]'); }, { text: 'Step 4 of 6' });
S('organiser', 'new--step4-format-league', 'organiser/#/new', 'Wizard step 4 for a league: Round robin / Round robin, then playoffs', `${NW} → League → … → Continue`, h => wizardTo(h, 4, { type: 'league' }), { text: 'Round robin, then playoffs' });
S('organiser', 'new--step5-form', 'organiser/#/new', 'Wizard step 5, Registration form: field rules, Add your own question, entry controls, Preview the form', `${NW} → … → Continue`, h => wizardTo(h, 5), { text: 'Step 5 of 6' });
S('organiser', 'new--step5-form-league', 'organiser/#/new', 'Wizard step 5 for a league: team name, owner, player list fields; no partner option', `${NW} → League → … → Continue`, h => wizardTo(h, 5, { type: 'league' }), { text: 'Team owner name and mobile' });
S('organiser', 'new--step5-form-own-question-sheet', 'organiser/#/new', 'Your own question sheet from the wizard, "Pick from a list" selected', `${NW} → … → Add your own question → Pick from a list`, async h => { await wizardTo(h, 5); await h.click('[data-act=addq]'); await h.click('.sheet [data-act=noop][data-v=c]'); }, { ...sheet, text: 'Your own question' });
S('organiser', 'new--step5-form-question-added', 'organiser/#/new', 'Wizard step 5 with a custom question row (Remove button)', `${NW} → … → Add your own question → type → Add question`, async h => { await wizardTo(h, 5); await h.click('[data-act=addq]'); await h.fill('#q-t', 'Which club do you train at?'); await h.click('[data-act=addq2]'); }, { text: 'Which club do you train at?' });
S('organiser', 'new--step5-form-preview-sheet', 'organiser/#/new', 'Entry form preview sheet from the wizard', `${NW} → … → Preview the form`, async h => { await wizardTo(h, 5); await h.click('[data-act=preview]'); }, { ...sheet, text: 'Entry form preview' });
S('organiser', 'new--step5-form-date-error-toast', 'organiser/#/new', 'Wizard step 5, close date before open date: inline error and a toast on Continue', `${NW} → … → set Entries close before Entries open → Continue`, async h => { await wizardTo(h, 5); await h.fill('input[data-chg=close]', '2026-10-01'); await h.click('[data-act=nnext]'); }, { toast: true, text: 'Entries must close after they open.' });
S('organiser', 'new--step6-review', 'organiser/#/new', 'Wizard step 6, Review: summary with Edit links, Publish', `${NW} → … → Continue`, h => wizardTo(h, 6), { text: 'Step 6 of 6' });
S('organiser', 'new--step6-review-league', 'organiser/#/new', 'Wizard step 6 review for a league', `${NW} → League → … → Continue`, h => wizardTo(h, 6, { type: 'league' }), { text: 'Step 6 of 6' });
S('organiser', 'at-new--registration-after-publish-toast', 'organiser/#/at/t<timestamp>?tab=reg', 'After Publish: lands on the new tournament\'s Registration tab, toast "Published. Entries open on 20 Oct"', `${NW} → … → Publish`, async h => { await wizardTo(h, 6); await h.click('[data-act=publish]'); }, { toast: true, text: 'Winter Open' });
S('organiser', 'at-new--overview-after-publish', 'organiser/#/at/t<timestamp>?tab=overview', 'Overview of the newly published tournament: step 2 "Entries open" current', `${NW} → … → Publish → Overview`, async h => { await wizardTo(h, 6); await h.click('[data-act=publish]'); await h.click('nav.tabs a', 0); }, { text: 'Progress' });
S('organiser', 'tournaments--upcoming-after-publish', 'organiser/#/tournaments?s=up', 'Upcoming list with the newly published tournament tile', `${NW} → … → Publish → Tournaments → Upcoming`, async h => { await wizardTo(h, 6); await h.click('[data-act=publish]'); await h.go('/tournaments?s=up'); }, { text: 'Winter Open' });

/* ---- organiser: entries ---- */
S('organiser', 'entries--review', 'organiser/#/entries?s=review', 'Entries: money facts, places-taken bars, To review (4) with Reject / Approve', 'Entries tab', h => h.orgLogin('/entries'), { text: 'Places taken' });
S('organiser', 'entries--confirmed', 'organiser/#/entries?s=ok', 'Entries, Confirmed segment', 'Entries → Confirmed', h => h.orgLogin('/entries?s=ok'), { text: 'Places taken' });
S('organiser', 'entries--refunds', 'organiser/#/entries?s=refund', 'Entries, Refunds (1) segment with a Refund button', 'Entries → Refunds', h => h.orgLogin('/entries?s=refund'), { text: 'Refund' });
S('organiser', 'entries--review-approved-toast', 'organiser/#/entries?s=review', 'After Approve: row removed, count and tab badge drop to 3, toast', 'Entries → Approve on the first row', async h => { await h.orgLogin('/entries'); await h.click('[data-act=approve]'); }, { toast: true, text: 'To review (3)' });
S('organiser', 'entries--review-rejected-toast', 'organiser/#/entries?s=review', 'After Reject: row removed, toast "Rejected. The player is told and refunded."', 'Entries → Reject on the first row', async h => { await h.orgLogin('/entries'); await h.click('[data-act=reject]'); }, { toast: true, text: 'To review (3)' });
S('organiser', 'entries--review-empty', 'organiser/#/entries?s=review', 'To review empty: "All caught up.", tab badge hidden', 'Entries → approve or reject all four', async h => { await h.orgLogin('/entries'); for (let i = 0; i < 4; i++) await h.click('[data-act=approve]'); }, { text: 'All caught up.' });
S('organiser', 'entries--refunds-refunded-toast', 'organiser/#/entries?s=refund', 'After Refund: tag "Refunded", Refunded total ₹1,400, toast', 'Entries → Refunds → Refund', async h => { await h.orgLogin('/entries?s=refund'); await h.click('[data-act=refund]'); }, { toast: true, text: 'Refunded' });

/* ---- organiser: setup ---- */
S('organiser', 'setup', 'organiser/#/setup', 'Setup: four rows and Log out', 'Setup tab', h => h.orgLogin('/setup'), { text: 'Set once, change any time.' });
S('organiser', 'courts', 'organiser/#/courts', 'Courts and referees: referee per court, masked PIN, New PIN', 'Setup → Courts and referees', h => h.orgLogin('/courts'), { text: 'New PIN' });
S('organiser', 'courts--new-pin-toast', 'organiser/#/courts', 'New PIN: only a toast "New PIN sent to S. Ghosh by WhatsApp"', 'Setup → Courts and referees → New PIN', async h => { await h.orgLogin('/courts'); await h.click('[data-act=toast]'); }, { toast: true });
S('organiser', 'streams', 'organiser/#/streams', 'Live streams: a YouTube link field per court, Save links', 'Setup → Live streams', h => h.orgLogin('/streams'), { text: 'Save links' });
S('organiser', 'streams--saved-toast', 'organiser/#/streams', 'Save links: only a toast', 'Setup → Live streams → Save links', async h => { await h.orgLogin('/streams'); await h.click('[data-act=toast]'); }, { toast: true });
S('organiser', 'logins', 'organiser/#/logins', 'Login codes: Email, WhatsApp, SMS options with cost, Save', 'Setup → Login codes', h => h.orgLogin('/logins'), { text: 'WhatsApp code' });
S('organiser', 'logins--saved-toast', 'organiser/#/logins', 'Save: only a toast "Login options saved"', 'Setup → Login codes → Save', async h => { await h.orgLogin('/logins'); await h.click('[data-act=toast]'); }, { toast: true });
S('organiser', 'payments', 'organiser/#/payments', 'Payments: read-only Razorpay facts', 'Setup → Payments', h => h.orgLogin('/payments'), { text: 'Razorpay, connected' });

/* ---- referee ---- */
const RL = 'Organiser login → Referee';
S('referee', 'login--referee', 'organiser/#/today', 'Login gate, Referee segment: court chips, 4-digit PIN boxes, Start scoring', RL, async h => { await h.org(); await h.click('[data-act=gmode][data-v=ref]'); }, { text: 'Start scoring' });
S('referee', 'login--referee-court3-pin-filled', 'organiser/#/today', 'Referee login with Court 3 chosen and the PIN typed', `${RL} → Court 3 → type 4 digits`, async h => { await h.org(); await h.click('[data-act=gmode][data-v=ref]'); await h.click('[data-act=rcourt][data-v="3"]'); await h.otp('2580'); }, { text: 'Start scoring' });
S('referee', 'login--referee-pin-error-toast', 'organiser/#/today', 'Start scoring with no PIN: toast "Enter the 4-digit court PIN"', `${RL} → Start scoring`, async h => { await h.org(); await h.click('[data-act=gmode][data-v=ref]'); await h.click('[data-act=rin]'); }, { toast: true });
S('referee', 'login--referee-court4-not-started-toast', 'organiser/#/today', 'Court whose match has not been started: toast "Court 4 opens for scoring when the organiser starts the 12:30 PM match"', `${RL} → Court 4 → PIN → Start scoring`, async h => { await h.org(); await h.click('[data-act=gmode][data-v=ref]'); await h.click('[data-act=rcourt][data-v="4"]'); await h.otp('2580'); await h.click('[data-act=rin]'); }, { toast: true });
const RS1 = `${RL} → Court 1 → PIN → Start scoring`;
S('referee', 'score-m101--start', 'organiser/#/score/m101', 'Scorer as opened, doubles side-out, game 2: score call, two tap halves, serving outline, game dots, Undo / Timeout / Confirm (dimmed)', RS1, h => h.refLogin(1), scorer);
S('referee', 'score-m101--after-taps', 'organiser/#/score/m101', 'Scorer after five rallies: score, server number and serving side updated', `${RS1} → tap top, bottom, bottom, top, top`, async h => { await h.refLogin(1); await h.tap('abbaa'); }, scorer);
S('referee', 'score-m101--undo-toast', 'organiser/#/score/m101', 'Undo: last rally removed, toast', `${RS1} → tap a half → Undo`, async h => { await h.refLogin(1); await h.tap('a'); await h.click('[data-act=undo]'); }, { ...scorer, toast: true });
S('referee', 'score-m101--timeout-toast', 'organiser/#/score/m101', 'Timeout: only a toast "Timeout started, 60 seconds" (no countdown)', `${RS1} → Timeout`, async h => { await h.refLogin(1); await h.click('.sc-ctl [data-act=toast]', 0); }, { ...scorer, toast: true });
S('referee', 'score-m101--confirm-too-early-toast', 'organiser/#/score/m101', 'Confirm before the match is over: toast "Only confirm once the match is over"', `${RS1} → Confirm`, async h => { await h.refLogin(1); await h.click('.sc-ctl [data-act=toast]', 1); }, { ...scorer, toast: true });
S('referee', 'score-m101--offline', 'organiser/#/score/m101', 'Scorer offline: pill reads "Offline", note "0 rallies saved on this phone"', `${RS1} → tap the Online pill`, async h => { await h.refLogin(1); await h.click('[data-act=net]'); }, scorer);
S('referee', 'score-m101--offline-queued', 'organiser/#/score/m101', 'Scorer offline with three rallies queued on the phone', `${RS1} → Online pill → tap three rallies`, async h => { await h.refLogin(1); await h.click('[data-act=net]'); await h.tap('aba'); }, scorer);
S('referee', 'score-m101--back-online-synced-toast', 'organiser/#/score/m101', 'Back online: toast "Sent 3 saved rallies", note "Synced. Viewers see the latest score."', `${RS1} → Online pill → three rallies → Offline pill`, async h => { await h.refLogin(1); await h.click('[data-act=net]'); await h.tap('aba'); await h.click('[data-act=net]'); }, { ...scorer, toast: true });
S('referee', 'score-m101--final-confirm', 'organiser/#/score/m101', 'Scorer at the end of a doubles match: call reads "Final", halves disabled, yellow Confirm result', `${RS1} → tap the top half until the match ends`, async h => { await h.refLogin(1); await h.tapUntilDone('a'); }, scorer);
const RS3 = `${RL} → Court 3 → PIN → Start scoring`;
S('referee', 'score-m103--start', 'organiser/#/score/m103', 'Scorer for singles, rally scoring (two-number call, one game dot)', RS3, h => h.refLogin(3), scorer);
S('referee', 'score-m103--final-confirm', 'organiser/#/score/m103', 'Scorer at the end of a singles match: Final, Confirm result', `${RS3} → tap the bottom half until the match ends`, async h => { await h.refLogin(3); await h.tapUntilDone('b'); }, scorer);
S('referee', 'score-m103--confirmed-back-to-login-toast', 'organiser/#/today', 'After Confirm result as a referee: toast, and the referee is returned to the login gate', `${RS3} → play to the end → Confirm result`, async h => { await h.refLogin(3); await h.tapUntilDone('b'); await h.click('[data-act=lock]'); }, { toast: true, text: 'Start scoring' });

/* ----------------------------------------------------------- capturing */
async function settle(page, st) {
  return page.evaluate(async ({ keepToast }) => {
    await document.fonts.ready;
    const a = document.activeElement; if (a && a !== document.body) a.blur();
    const t = document.getElementById('toast');
    const html = t ? t.innerHTML : '';
    if (t && !keepToast) t.innerHTML = '';
    return html;
  }, { keepToast: !!st.toast });
}

async function verify(page, st) {
  const has = sel => page.locator(sel).count();
  if (st.mode !== 'splash' && await has('#splash')) throw new Error('splash still on screen');
  if (st.mode === 'splash' && !(await has('#splash'))) throw new Error('splash missing');
  if (st.mode === 'sheet' && !(await has('.scrim .sheet'))) throw new Error('sheet not open');
  if (st.mode === 'scorer' && !(await has('.scorer'))) throw new Error('scorer not open');
  if (st.mode === 'page' && (await has('.scrim') || await has('.scorer'))) throw new Error('unexpected overlay');
  if (st.toast && !(await has('#toast div'))) throw new Error('toast missing');
  if (st.text) { const body = await page.evaluate(() => document.body.innerText); if (!body.toLowerCase().includes(st.text.toLowerCase())) throw new Error(`expected text not on screen: "${st.text}"`); }
}

async function shoot(page, st, toastHtml) {
  const dir = path.join(OUT, st.view);
  await fsp.mkdir(dir, { recursive: true });
  const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const files = [];
  for (const [w, vh] of VIEWPORTS) {
    await page.setViewportSize({ width: w, height: vh });
    await frame();
    let hgt = vh;
    for (let i = 0; i < 3; i++) {
      const need = await page.evaluate(mode => {
        if (mode === 'page') return document.documentElement.scrollHeight;
        if (mode === 'sheet') { const s = document.querySelector('.sheet'); return s && s.scrollHeight > s.clientHeight + 1 ? Math.ceil(s.scrollHeight / 0.88) + 2 : 0; }
        return 0;
      }, st.mode);
      if (need <= hgt) break;
      hgt = need; await page.setViewportSize({ width: w, height: hgt }); await frame();
    }
    await page.evaluate(() => scrollTo(0, 0));
    for (const scheme of SCHEMES) {
      await page.emulateMedia({ colorScheme: scheme });
      if (st.toast) await page.evaluate(html => { const t = document.getElementById('toast'); if (t && !t.innerHTML) t.innerHTML = html; }, toastHtml);
      await frame();
      const file = path.join(dir, `${st.slug}__${w}-${scheme}.png`);
      await page.screenshot({ path: file, animations: 'disabled', caret: 'hide', scale: 'css' });
      files.push(file);
    }
  }
  return files;
}

async function capture(browser, base, st) {
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0][0], height: VIEWPORTS[0][1] }, deviceScaleFactor: 1, colorScheme: 'light', locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  try {
    await st.run(helpers(page, base));
    const toastHtml = await settle(page, st);
    if (st.toast && !toastHtml) throw new Error('toast missing');
    if (st.toast) {
      // let the prototype's own 2.6 s dismiss timer fire, then put the toast back so it stays for all six pictures
      await page.waitForTimeout(2700);
      await page.evaluate(html => { document.getElementById('toast').innerHTML = html; }, toastHtml);
    }
    await page.mouse.move(0, 0);
    await verify(page, st);
    return await shoot(page, st, toastHtml);
  } finally { await context.close(); }
}

/* --------------------------------------------------------------- index */
const NOTES = `## How the pictures were taken

- Script: \`scripts/reference/capture-prototype.mjs\` (Playwright + Chromium, deviceScaleFactor 1). Re-run it to regenerate every file and this index.
- Each state is captured at 390x844, 768x1024 and 1440x900, in light and dark: \`<view>/<slug>__<width>-<light|dark>.png\`.
- Dark mode in the prototype is \`@media (prefers-color-scheme: dark)\` (a \`data-theme="light|dark"\` attribute on \`<html>\` can force either, but nothing in the prototype sets it). The script switches the emulated colour scheme.
- The prototype is loaded with its own \`?still=1\` flag (no splash, no random live-score ticker) so pictures are repeatable. The splash is captured separately with \`?splash=1\`.
- Mode **page**: full page. The viewport is grown to the document height, so the fixed bottom tab bar (390 and 768) appears once at the bottom of the picture. In a real 844 px tall phone it stays pinned to the bottom of the screen while the page scrolls under it.
- Mode **sheet**, **scorer**, **splash**: fixed overlays, so the picture is the viewport. A bottom sheet taller than 88% of the viewport scrolls inside itself in the prototype; for those the viewport was grown just enough to show the whole sheet.
- Toasts dismiss themselves after 2.6 s. Slugs ending in \`-toast\` hold the toast on screen; every other state is captured after the toast has gone.
- State lives in memory only. A reload resets logins, entries, follows, draws and wizard progress, so every state is reached from a fresh load by the click path in the table. Where the table gives a hash route, the script jumps there by changing the hash inside the loaded document (same result as the click path).

## Not reachable, or reachable only by URL

- **Team owner view**: the walkthrough (pp. 24-25) and the copy mention a "team owner app", but the prototype contains no owner view or route. Nothing to capture.
- **Practice mode** and the five other sports: "Coming soon" cards with no destination.
- **Card and Net banking** in the Razorpay sheet: all three rows do the same thing as UPI (instant success). There is no failure, pending or cancelled payment state.
- **Completed match control** (\`organiser/#/cm/m091\`): no link leads to a completed match from Today; captured by URL. It becomes reachable by click only after a walkover or a confirmed result.
- **Match-centre tabs on an upcoming match**: \`?tab=card\` or \`?tab=watch\` on an upcoming match shows the same "Starts at" message and no tab bar, so there is one state per upcoming match.
- **Standings and Bracket on the two completed tournaments** render the Kolkata Open's hard-coded group table and bracket (including its live matches); captured as they appear.
- **Referee after closing the scorer**: the close button sends a referee back to the login gate (captured as \`referee/score-m103--confirmed-back-to-login-toast\`). A referee has no other screen.
- **Entry for a tournament without open entries** (\`hub/#/enter/kol26\`): reachable only by typing the URL; fee renders as "₹NaN". Not captured.
- **Unknown routes** fall back to Home (hub) or Today (organiser); unknown ids fall back to the first tournament, match or player. Not captured.

## What a full-page picture cannot show

- Horizontal rails (On court now, Tournaments, Champions, Top players on Home; Courts on Today; the bracket; the tab strip on narrow screens) scroll sideways. The pictures show the first screenful; the 1440 picture shows the most.
- Motion: the hero ball flight, the pulsing Live dot, the sheet slide-up, the score flash when the live ticker adds a rally, the ball on the Watch tab. Pictures show the resting state.

## Prototype rendering defects (captured as they render; do not copy)

- \`hub/#/pickleball\`: the chevron on the Tournaments card has no size and draws as a huge diagonal bar.
- Secondary buttons (\`.btn.sec\`: Back, Log out, Add your own question, Preview the form, Go to my entries, Unfollow) share a class name with page sections and pick up their top padding, so the label sits low in the pill.
- \`hub/#/t/<id>?tab=bracket\`: the fourth quarter-final card is clipped at the bottom.
- Tournament admin Registration tab: the tag reads "Entries closed" for Diwali Doubles Bash and Flexon Team League while their entries are open (it only reads "Entries open" for a tournament published in the same session).

## Behaviour that is simulated (a toast or a hard-coded value, nothing behind it)

Hub
- Follow (match) and Follow tournament: remembered in memory and confirmed by a toast; no alert is ever created. The Alerts list is three fixed rows with a read flag.
- Watch tab: no video. Pressing play shows a ball moving over a court drawing.
- Entry flow: no field validation on details or partner; any six digits verify; every Razorpay row succeeds at once; the ticket is always #FX-2471 "by UPI"; "places taken" numbers are fixed; date of birth, T-shirt, gender, DUPR and "Find me a partner" are not stored. The step counter is global, so leaving mid-way and entering another tournament resumes at the same step.
- Player log in: the number or email is not used; WhatsApp / SMS is cosmetic; Me always shows Aarav Sen unless the entry form was filled; "My player profile" always opens Aarav Sen.
- Player profile: last 5 matches and the round reached are derived from the player id, not from results.
- Standings, Bracket and tomorrow's schedule are fixed content, the same for every tournament. The Home hero and the Matches badge "3" are fixed.
- Live scores: with the ticker on, a random rally is added to courts 2 and 3 every 5.2 s.

Organiser and referee
- Organiser login accepts any email and any six digits; the name "S. Mukherjee" is fixed. Referee login accepts any four digits; the court needs a live match.
- Today: "of 42", "Next start 12:30 PM", "On time" and "stream on" are fixed.
- Match control: Correct the result is a toast only. Move changes the time and court in memory and always shows the team-lineup warning, league or not. Walkover records 11-0, 11-0.
- Scorer: Timeout is a toast with no timer; Online / Offline is a manual switch, not real connectivity; the queue and "Synced" note are counters.
- Entries: Collected, Razorpay fees and the places-taken bars are fixed; Approve, Reject and Refund edit in-memory lists.
- Setup: New PIN, Save links and Save (login codes) are toasts only; Payments is static text.
- Tournament admin: Save changes and Copy entry link are toasts only; Edit entry Save is a toast and the sheet stays open; every category lists the same 18 pairs; Add entry adds to that one shared list; the Access switch is a toast; the draft-schedule Move is a toast; the schedule builder shows the first 12 slots of one category; live and past tournaments all show the Kolkata Open's draw; past tournaments have an empty schedule; a league draw lists doubles pairs instead of teams.
- New tournament: "Pick from a list" has no way to enter options; Publish adds the tournament to the organiser lists for this page load only (the hub never sees it).
`;

async function writeIndex() {
  const rows = [];
  let files = 0, missing = 0;
  for (const st of STATES) {
    let n = 0;
    for (const [w] of VIEWPORTS) for (const s of SCHEMES) if (fs.existsSync(path.join(OUT, st.view, `${st.slug}__${w}-${s}.png`))) n++;
    files += n; if (n < 6) missing++;
    const cell = x => String(x).replace(/\|/g, '\\|');
    rows.push(`| ${st.view} | \`${cell(st.route)}\` | ${cell(st.state)} | ${cell(st.how)} | ${st.mode} | \`${st.slug}\` |`);
  }
  const per = {}; for (const st of STATES) per[st.view] = (per[st.view] || 0) + 1;
  const md = `# Prototype screens: index

**${STATES.length} states, ${files} screenshot files** (${Object.entries(per).map(([k, v]) => `${k} ${v}`).join(', ')}). Each state has 6 files: 3 widths x light and dark.${missing ? ` ${missing} states are missing files: re-run the capture script.` : ''}

Source: \`reference/prototype/\` (hub = public and player view, organiser = organiser and referee view, landing = role picker at the prototype root).

${NOTES}
## States

| View | Hash route | State | How it is reached | Mode | Slug |
|---|---|---|---|---|---|
${rows.join('\n')}
`;
  await fsp.mkdir(OUT, { recursive: true });
  await fsp.writeFile(path.join(OUT, 'INDEX.md'), md);
  return { files, missing };
}

/* ---------------------------------------------------------------- main */
async function main() {
  const seen = new Set();
  for (const st of STATES) { const k = `${st.view}/${st.slug}`; if (seen.has(k)) throw new Error(`duplicate slug ${k}`); seen.add(k); }
  if (flag('--list')) { for (const st of STATES) console.log(`${st.view}/${st.slug}\t${st.mode}\t${st.route}`); console.log(`${STATES.length} states`); return; }
  if (flag('--index-only')) { console.log(await writeIndex()); return; }

  let base = arg('--base'), server = null;
  if (!base) { ({ server, base } = await serve(PROTO)); }
  base = base.replace(/\/$/, '');
  const todo = STATES.filter(st => !ONLY || ONLY.test(`${st.view}/${st.slug}`));
  console.log(`capturing ${todo.length} of ${STATES.length} states from ${base} into ${path.relative(ROOT, OUT)}/`);

  const browser = await chromium.launch();
  const failed = [];
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (next < todo.length) {
      const st = todo[next++];
      let err;
      for (let attempt = 0; attempt < 2; attempt++) {
        try { await capture(browser, base, st); err = null; break; } catch (e) { err = e; }
      }
      done++;
      if (err) { failed.push([st, err]); console.log(`FAIL ${st.view}/${st.slug}: ${String(err.message).split('\n')[0]}`); }
      else if (done % 20 === 0 || done === todo.length) console.log(`  ${done}/${todo.length}`);
    }
  }));
  await browser.close();
  if (server) server.close();
  const idx = await writeIndex();
  console.log(`done: ${todo.length - failed.length} states captured, ${failed.length} failed, ${idx.files} files on disk, INDEX.md written`);
  if (failed.length) process.exitCode = 1;
}

main().catch(e => { console.error(e); process.exit(1); });
