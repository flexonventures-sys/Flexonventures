<!-- cover:start -->

# FLEXON web app: handover

**Prototype 1 · now live in production on a real backend**

28 Nov 2026, final state of prototype 1 · updated 5 Dec 2026 for production · living document (decision D-29)

**What this is.** The handover of the FLEXON web app from the frontend build to the backend engineer. Every view runs today against a mock backend that behaves the way the real backend must: the same roles, the same rules, the same errors. 243 of 247 features are verified, the matchday simulation passes 8 of 8 steps, and the review web app has a link for each role. **Since 5 Dec 2026 the same web app runs in production** at `www.flexonventures.in`: the mock backend's own handlers run on the server over the live database, and a full matchday passes 28 of 28 steps on the live site (see "Production update" below).

**How to use it.**

1. Read part 1 (what is built) and part 2 (for the backend engineer).
2. Open the review links (one per role) or run the web app on the mock backend, and study it: every view, every role, the mock controls.
3. Answer the questions in part 2 and tick the approval checklist.
4. Expand part 3, the founder questionnaire, into the founder demo, so that FLEXON's founder approves the open choices and supplies the missing data.

This is prototype 1. It changes as the engineer answers and as the founder decides. Add a row to `docs/decisions.md` for every decision (never edit an old row), and update this file and its PDF.

**Regenerate the PDF** (from this folder): `node docs/handover/build-pdf.cjs`

<!-- cover:end -->

## Contents

- [Status key and sources](#status-key-and-sources)
- [Final results](#final-results)
- [Production update (5 Dec 2026)](#production-update-5-dec-2026)
- [Verification record and declaration](#verification-record-and-declaration-5-dec-2026)
- [Review links, one per role](#review-links-one-per-role)
- [Part 1. What is built](#part-1-what-is-built)
  - [Features per view](#features-per-view)
  - [FLEXON home and Builds, Events, Venues](#1-flexon-home-and-builds-events-venues)
  - [FLEXON PLAY](#2-flexon-play)
  - [Referee](#3-referee)
  - [Organiser](#4-organiser)
  - [Team owner](#5-team-owner)
  - [Cross-cutting](#6-cross-cutting)
- [Part 2. For the backend engineer](#part-2-for-the-backend-engineer)
- [Part 3. Founder questionnaire (draft for the engineer to expand)](#part-3-founder-questionnaire-draft-for-the-engineer-to-expand)
- [Appendix A. Feature index](#appendix-a-feature-index)
- [Appendix B. Decision ids](#appendix-b-decision-ids)

## Status key and sources

Every status in this document is the `status` field of `docs/feature_list.json`, which the conductor set from the final full suite and the fixes after it.

| Status | Meaning |
|---|---|
| **Verified** | Field value `verified`. A view feature: an end-to-end spec (`e2e/features/<id>.spec.ts`) runs its acceptance steps in Playwright, and screenshots exist at 390, 768 and 1440 px in light and dark (`docs/evidence/<id>/`). An engine, contract or system feature with no screen of its own: the unit and build checks its `evidence` field names (`npm run verify`), or the report it names (`docs/performance.md`, `docs/native-readiness.md`, the matchday report). |
| **Built** | Field value `built`. In the code, with a named gap. The reason is given. |
| **Open** | Field value `todo`. Not built in prototype 1. |

Where the evidence is:

- `docs/evidence/<id>/`: 199 feature folders, 192 of them with screenshots. MD-001 to MD-006 point to the matchday set, and NEW-027 (an engine) holds its unit-test output.
- `docs/evidence/_matchday/`: the matchday simulation (report, `results-390.json`, `results-1440.json`, 148 screenshots).
- `docs/evidence/_critique/` (earlier critiques) and `docs/design/critique-final.md` (the final one).
- `docs/evidence/SYS-artifact/` (the review web app, proved at 390 and 1440), `SYS-kit/`, `SYS-scaffold/`, `SYS-demo-dock/`, `ORG-HOME/` (the home editor).
- `docs/accessibility.md`, `docs/performance.md`, `docs/native-readiness.md`, `docs/security-review.md`.
- Screenshots below are phone 390 px, light theme, unless the caption says 1440 (desktop) or dark.

## Final results

| Check | Result | Where |
|---|---|---|
| Unit tests | 1,203 tests in 77 suites, all passed (`npm run verify` green) | Jest, `src/**/__tests__` |
| Final full end-to-end suite | 703 passed, 6 failed, 17 skipped. The 6 failures ran against the build before the final fixes (D-34) | Playwright at 390, 768 and 1440 |
| Rerun after the fixes | The 6 then passed on the fixed build, in a targeted run of 92 passed and 0 failed (7 skipped) | The specs of the features the fixes touched |
| Matchday simulation | 8 of 8 steps pass at 390 and at 1440, after the fixes D1 to D5 (the first run passed 7 of 8) | `docs/evidence/_matchday/` |
| Accessibility | axe-core 4.14.1 (WCAG 2.1 AA) on 22 routes at 390 and 1440, light and dark: 0 serious or critical violations. Every control reached by Tab, with a focus ring and a name | `docs/accessibility.md`, `e2e/features/SYS-a11y.spec.ts` |
| Performance | First-load JavaScript of `/` on the Supabase (production) build: 619 KiB gzip (618.6), against a budget of about 620. CLS 0 on `/`. LCP 3.4 s at 390 on Fast 3G with a 4x slower CPU | `docs/performance.md` |
| Native readiness | iOS (2,278 modules) and Android (2,274) bundles build with `expo export`. Not run on a device or simulator. A 13-item work list | `docs/native-readiness.md` |
| Security review | Medium risk: the frontend is in good shape; the planned backend is not ready for go-live until the must-do list in part 2 is built | `docs/security-review.md` |
| Final design critique | No P0. Failed narrowly on 9 P1s in 7 views; all 9 were fixed after it (D-34). No critique rerun is recorded after the fixes | `docs/design/critique-final.md` |

## Production update (5 Dec 2026)

The web app of this handover is live at `https://www.flexonventures.in` (also `flexonventures.vercel.app`; `flexonventures.in` redirects to www). Every view is the static export of this folder, unchanged in design; only what talks to the backend changed. The ticks below are checked on the live site.

**Done and live**

- [x] The front end is this folder's export, built with a new `live` adapter (`EXPO_PUBLIC_API_ADAPTER=live`, `src/api/live`): every method is one call to `/api/v1/rpc`; realtime reads an ordered event feed (`/api/v1/events`), updating views within about 2 seconds.
- [x] The backend runs the mock's own handlers, rules engines, access rules and the six state machines on the server (`server/engine.ts`, bundled with esbuild), so every view, role and rule behaves as in the review web app. No demo seed, no midnight rollover, the real clock, the ticker off, no `auth.demoCodeHint`.
- [x] The store lives in Supabase Postgres as cells (`fx_cells`, `fx_meta`, `fx_events`), one atomic commit per call (`fx_commit`) with optimistic concurrency; every server catches up by revision.
- [x] Player and team owner logins by email code, sent through Resend from `no-reply@flexonventures.in` (domain verified) in a FLEXON template with the official logo; Supabase email as the fallback.
- [x] Team owners may also log in by the email on the player profile that carries the registered mobile, when that mobile is proven (verified, or entered by an organiser at the desk). The contract lets an email code request name the owner role.
- [x] Organiser login by email and password for now (`/api/v1/organiser-login`, scrypt hash), which then runs the engine's own organiser login. Allow-list: `info@flexonventures.in`.
- [x] Referee court PINs hashed with HMAC-SHA256 (no plain PIN kept); new PINs drawn from the CSPRNG; the escalating lockout as built.
- [x] The official FLEXON Ventures logo in the favicon, PWA and apple icons, link previews (Open Graph, Twitter) and emails.
- [x] Play's Me for organisers, referees and owners says who is logged in, opens their view and logs out (V29).
- [x] Demo data removed: production starts empty (the earlier system's demo data is backed up locally).
- [x] Full matchday on the live site, 28 of 28 steps: organiser login, publish from the wizard's payload, desk entries, close entries, draw, schedule, court PIN, call, referee login and scoring under the official rules, live view, confirm, standings, organiser correction, history.

**Adjustments to the plan (decision rows to add)**

| Plan in this handover | What production does | Why |
|---|---|---|
| Supabase adapter with RLS, RPCs and Edge Functions (part 2) | The mock's handlers run in the Next.js API on Vercel over Postgres cells; one API route, one commit function | Keeps every rule and view exactly as verified; no rules written twice |
| Hostinger VPS with nginx (L-03) | Vercel, Mumbai region; the export served from `public/` with its routes and Content-Security-Policy | The project already deploys on Vercel |
| Organiser login by email code (ORG-001) | Email and password, for now | FLEXON's request; the code flow can return later |
| Player and owner codes on WhatsApp (L-11) | Email codes; WhatsApp switched off | Meta business verification and a permanent token are pending |
| Entry step 3 verifies the mobile by code | While no mobile code channel is on, the step keeps the mobile unverified and continues | Registration must not wait for WhatsApp |
| Partner confirms by mobile code | Shows "ask the organiser to pair you at the desk" | Needs WhatsApp |
| Realtime on private Supabase channels | An ordered event feed read every 1.5 seconds, filtered by who may hear each channel | Same channel rules; instant channels later |

**Still open**

- [ ] Razorpay: `payments.pay`, refunds and team fees answer `not_implemented` until the Razorpay functions and keys are in.
- [ ] WhatsApp codes and transactional messages: switch on after Meta verification, with the permanent token.
- [ ] Partner confirmation by link (needs WhatsApp).
- [ ] Login codes kept readable in the store (server key only): hash them at rest.
- [ ] Uploaded photos kept in the store: move to a storage bucket with re-encoding.
- [ ] Web push (NEW-011), install prompt (NEW-012), passkeys (NEW-029).
- [ ] MX records for `flexonventures.in`, so `info@flexonventures.in` receives mail.

## Verification record and declaration (5 Dec 2026)

This is the official record of the work declared in "Production update". Each statement above was checked on the live site; only what passed is ticked, and what was not done or not checked is left open with a note.

**How it was verified.** On 5 Dec 2026 between 07:40 and 08:05 UTC, scripted checks called the production API and pages at `https://www.flexonventures.in` with real sessions (organiser, referee, visitor). Checks that change data ran on a throwaway tournament; the database store was snapshotted before and restored exactly afterwards, so production holds no test data. The matchday run of 28 steps was made the same way earlier the same day.

| # | Statement checked | Result | Evidence |
|---|---|---|---|
| V1 | Security headers on the web app pages (CSP with script hashes, HSTS, nosniff, no framing) | ☑ Pass | CSP 681 chars; HSTS "max-age=31536000"; X-Frame-Options "DENY" |
| V2 | Link preview and logo tags on the pages | ☑ Pass | og:image present in / |
| V3 | Organiser password login: right password logs in; a wrong password and an unlisted email get the same answer | ☑ Pass | right 204, wrong 401, unlisted 401 |
| V4 | The organiser session acts as organiser and is the only organiser on the allow-list | ☑ Pass | role organiser, Flexon Admin |
| V5 | Login channels: email only; a WhatsApp code request is refused | ☑ Pass | channels ["email"]; WhatsApp: This login channel is switched off |
| V6 | A second code to the same email before the resend timer is refused (per-destination limit) | ☑ Pass | first ok=true; second rate_limited |
| V7 | A wrong code is refused and counts an attempt | ☑ Pass | code_invalid, attempts left 4 |
| V8 | A tournament the organiser publishes shows on the public list at once | ☑ Pass | public list has 1 tournament(s) incl. zz-verification |
| V9 | Public player profiles carry no mobile or email | ☑ Pass | 5 public profiles; no mobile/email keys |
| V10 | A guessable PIN (1234) is refused | ☑ Pass | validation: Choose a PIN that is harder to guess: no repeated digits, runs like 1234, or years |
| V11 | New PIN without typing one: the web app makes one | ☑ Pass | answer keys: number, refereeName, refereeMobile, streamUrl, hasPin, pinSetAt |
| V12 | A referee logs in with the court and its PIN | ☑ Pass | role referee, court 1 |
| V13 | A wrong PIN is refused | ☑ Pass | pin_invalid |
| V14 | A new PIN ends that court's referee session at once | ☑ Pass | referee session after new PIN: null |
| V15 | The same rally sent twice counts once (offline replays are safe) | ☑ Pass | counted 1; resend ok=true |
| V16 | A visitor cannot score | ☑ Pass | unauthenticated |
| V17 | Realtime: the public feed carries the match's score events | ☑ Pass | 4 events on match:zz-verification-m001 |
| V18 | Realtime: organiser channels are refused to a visitor | ☑ Pass | refused ["organiser:today"] |
| V19 | Only an organiser can correct a result | ☑ Pass | organiser: invalid_state; visitor: unauthenticated |
| V20 | Every change is in the activity log | ☑ Pass | 9 log lines |
| V21 | Online payment is switched off until Razorpay | ☑ Pass | not_implemented |
| V22 | Log out ends the session | ☑ Pass | after logout: null |
| V23 | Dynamic pages (tournament, match, player, referee court) load their scripts | ☑ Pass | /_expo/static/js/web/[id]-5121bfecc2a00133714e7771c9ae84a4.js -> 200 |
| V24 | No court PIN is stored in plain form | ☑ Pass | 0 cells contain the test PINs |
| V25 | Five wrong PINs lock that court on that device for a while | ☑ Pass | 5th: too_many_attempts; 6th: too_many_attempts, retryAt 2026-12-05T07:47:31.174Z |
| V26 | A scorer token works only in the session that claimed it | ☑ Pass | other session: scorer_locked |
| V27 | The public database key cannot read the store | ☑ Pass | 200 [] |
| V28 | Bad input is refused by the server schema | ☑ Pass | validation on clientId |
| V29 | Play's Me for an organiser shows who is logged in, opens their view and logs out | ☑ Pass | login 204; You are logged in as Flexon Admin, organiser; open-view and logout shown; session after logout null (a first attempt read the page after 4 s, before it had loaded) |

**Other checks**

| Check | Result |
|---|---|
| Full matchday on the live site (organiser, entries, draw, schedule, PIN, referee scoring, live view, confirm, correction, history) | ☑ 28 of 28 steps |
| Email codes through Resend from no-reply@flexonventures.in to two real addresses | ☑ accepted by Resend (message ids received); delivery to be confirmed by the recipients |
| Captain email login rule (desk-entered captain gets a code; a self-typed mobile does not) | ☑ engine test |
| Next.js app unit tests | ☑ 42 of 42 |
| Frontend unit tests (`npx jest --ci`) | ☐ 1,135 to 1,144 of 1,151 in a full run: 3 suites need the `reference/` folder (not in this copy), 2 hooks suites time out under the full run and pass on their own (25 of 25). The 2 suites the production change affected were updated and pass (67 of 67) |
| Frontend lint | ☐ 5 errors: 1 from the missing `reference/` folder, 4 file-name casing errors that occur only on Windows |
| Playwright end-to-end suite and the Playwright matchday simulation | ☐ not run against production |

**Declaration.** The work listed as done in "Production update" is built, deployed to production on 5 Dec 2026, and verified as recorded above. Items marked open are not done. Payments (Razorpay) and WhatsApp codes are switched off and are not declared as working.

Prepared by: the FLEXON engineering build · Date: 5 Dec 2026

Accepted for FLEXON Ventures: ______________________ Signature: ______________________ Date: ____________

## Review links, one per role

The review web app is the real static export on the mock backend, published as one private claude.ai artifact (D-27, D-30): **https://claude.ai/artifact/DkDv23Rq3abqymZwkL6paA**. One page serves every role, so every tab shares one demo backend: what the organiser changes shows in the player's, referee's and captain's tabs. Each tab keeps its own sign-in, so four role tabs can be open at once.

| Link | Opens | Sign in with |
|---|---|---|
| `#organiser` | Organiser log in | `ops@flexonventures.in`; the code through the labelled Paste helper |
| `#referee` | Referee log in | A court (1 to 4) and PIN 2580, filled by the labelled helper |
| `#captain` | Team owner log in | `98300 12345` (Aarav Sen, owner of Salt Lake Smashers); the code through the labelled Paste helper |
| `#player` | FLEXON PLAY (log in from Me) | `98300 40097` (Tanvi Shah); the code through the labelled Paste helper |
| `#home` | FLEXON home | No login |
| `#builds`, `#events`, `#venues` | The information views | No login |
| `#tools` | FLEXON home with the Demo dock in that tab only | The dock's "Be someone", "Go to" and matchday controls (move the clock 30 minutes: the lineup window opens 30 minutes before a tie) |

The role links show no Demo dock: each role signs in by its real flow. No SMS, WhatsApp or email is sent and no money moves. Downloads (CSV export, QR code, printable sheets) do not work inside the claude.ai artifact viewer; they work in the real deploy. How the artifact is built and proved: `docs/handover/artifact.md`.

![Organiser link](docs/evidence/SYS-artifact/0-organiser-link-390-light.png) ![Referee court](docs/evidence/SYS-artifact/8-referee-court-390-light.png) ![Captain's tie](docs/evidence/SYS-artifact/9-captain-tie-390-light.png) ![Player's Me](docs/evidence/SYS-artifact/10-player-me-390-light.png)

Seed data on the mock (D-04): today is always day 3 of the Kolkata Open (`kol26`), and the Diwali Doubles Bash (`diwali`) is always open for entry. The clock starts at 12:06 PM and a ticker plays rallies on live matches.

---

# Part 1. What is built

FLEXON is one web app on one domain (L-01): the FLEXON home `/`, FLEXON PLAY `/play`, the organiser view `/organiser`, the referee view `/ref`, the team owner view `/owner`, and one information view each at `/builds`, `/events` and `/venues`. Pickleball is live; padel, badminton, tennis, table tennis, squash and practice mode say "Coming soon" (L-09). The rules follow the official USA Pickleball 2026 rulebook, adopted by the IPA (D-20 to D-23).

In numbers: 247 features in `docs/feature_list.json`: 243 verified, 1 built, 3 open. 156 API methods in 18 namespaces, plus 1 mock-only method, 7 realtime channel families and 35 error codes (`docs/api-contract.md`). 76 HTML pages in the static export.

## Features per view

Counted from the `status` and `view` fields of `docs/feature_list.json` (28 Nov 2026, final).

| View | Verified | Built | Open | Total |
|---|---|---|---|---|
| FLEXON home (`home`) | 5 | 0 | 0 | 5 |
| Builds (`builds`) | 1 | 0 | 0 | 1 |
| Events (`events`) | 1 | 0 | 0 | 1 |
| Venues (`venues`) | 1 | 0 | 0 | 1 |
| FLEXON PLAY (`play`) | 56 | 0 | 0 | 56 |
| Organiser (`organiser`) | 84 | 0 | 0 | 84 |
| Referee (`referee`) | 23 | 0 | 0 | 23 |
| Team owner (`owner`) | 17 | 0 | 0 | 17 |
| Matchday simulation (`matchday`) | 6 | 0 | 0 | 6 |
| System, engines and hardening (`system`) | 49 | 1 | 3 | 53 |
| **Total** | **243** | **1** | **3** | **247** |

Not verified: HRD-004 is built (every view checked at three sizes, 390, 768 and 1440; the proposal's fourth size waits for FLEXON, A-14). Open, not built in prototype 1: NEW-011 (web push for follows), NEW-012 (install prompt, unread count on the icon, reopen where you were) and NEW-029 (passkeys, proposed only, A-10).

## 1. FLEXON home and Builds, Events, Venues

**Purpose.** The front door of the FLEXON ecosystem: the four businesses first (FLEXON PLAY, BUILDS, EVENTS, VENUES), with PLAY open now and the other three taking enquiries. Home is for players and visitors; referees, captains and organisers have their own links (D-31).

### The FLEXON home: night match broadcast (D-31, D-33, D-34)

- **Four businesses first.** `/` opens on the four tiles of `reference/docs/ecosystem.jpg`. PLAY dominates at every width and opens `/play`; BUILDS, EVENTS and VENUES each show Enquire, or Coming soon and open nothing. Status words: Open now, Taking enquiries, Coming soon. Tiles have solid colour panels with the yellow edge.
- **The Serve intro.** A dark arena; the floodlights snap on as the ball bounces into each tile, a light sweep, then the match-open wordmark with the THE SPORTS ECOSYSTEM strip. About 2 seconds, once per visit, skippable (a 44 px "Skip intro" pill, or a tap or key), none under reduced motion.
- **Picture loops.** A 4.5-second loop over each business's night still: it loads after the intro, plays only on screen, never under reduced motion or Save-Data, and never for a Coming soon tile. The loops close with a 125 ms crossfade, re-cut after the final critique from the files already in the repository (no paid run). A loop belongs to its shipped still: once the organiser uploads another picture, that tile shows the new still and no loop.
- **Live ticker** of real facts from the API: the live tournament and day, each live court with its match, matches played, and entries open with the fee and places left, updating with no reload. Pause stops the crawl, the loops and the slight floodlight flicker. These three are the approved exceptions to D-19 (D-33); the live pulse on PLAY is left out.
- **No role logins on the home.** Live scores and the Kolkata Open banner live inside PLAY, and Play links back to the FLEXON home.
- **The enquiry band** below the four businesses: Enquire on a tile scrolls to the form with that business chosen.
- **Edited by the organiser.** Each business's name, one line (up to 140 characters), status, picture and order come from the API (`site.getHome`) and are edited at `/organiser/setup/home` (ORG-HOME). Every change is one `site_edit` line of the activity log and reaches an open home with no reload. FLEXON PLAY always stays first and Open now. The edits reach every place a business appears: `/builds`, `/events`, `/venues`, the Play side rail and its More from FLEXON links, the footer and the enquiry form (D-34).
- **Pictures and loops** were made with HeyGen at Ishan's request, 24 credits for all pictures and loops (D-31). Sources: `docs/design/directions/home-v3/photos/SOURCES.md` (the day and night stills), `docs/design/directions/home-v4/loops/SOURCES.md` (the loops) and `assets/video/home/SOURCES.md` (the shipped loops and the re-cut). HeyGen's terms for commercial use are to be checked before public launch (part 3).
- **Measured.** CLS on `/` went from 0.42 to 0; LCP is 3.4 s at 390 on Fast 3G with a 4x slower CPU (the shipped PLAY still is in the static page). The four stills (539 KiB) load as the businesses arrive and the four loops (1.8 MiB) only after the intro and only on screen, so neither is in the first-load JavaScript (`docs/performance.md`).

Features: ECO-001 (intro), ECO-002 (the four businesses), ECO-003 (no role logins; Play links home), NEW-005 (live ticker), ECO-008 (enquiry band) · Status: **verified** (5 of 5). The home editor, ORG-HOME, is in the organiser view: **verified**.

![FLEXON home](docs/evidence/ECO-002/businesses-390-light.png) ![The Serve intro, dark](docs/evidence/ECO-001/intro-frame-390-dark.png) ![Live ticker, 1440](docs/evidence/NEW-005/ticker-1440-light.png)

![Home editor, 1440](docs/evidence/ORG-HOME/editor-1440-light.png) ![Edit a business](docs/evidence/ORG-HOME/sheet-390-light.png) ![VENUES set to Coming soon](docs/evidence/ORG-HOME/venues-coming-soon-390-light.png)

### Enquiry band on the home

- The form with WhatsApp and call links beside it. Sending an enquiry for Venues shows a confirmation and reaches the organiser's enquiry list.

Features: ECO-008 · Status: **verified**. The WhatsApp and call links stay hidden until FLEXON's number is set in `src/copy/eco.ts` (`contactMobile`; questions-log 24, open question A-13). **The number is pending from Ishan**; acceptance step 4 and its test stay `fixme` until then.

![Home enquiry band](docs/evidence/ECO-008/sent-390-light.png)

### Builds, Events and Venues, and the enquiry form

- One information view per business: what it does, how it works, and an enquiry form (name, mobile, email, message, business). Title, line and status come from the organiser's home edits; a Coming soon business's view says Coming soon with no form, and it is not an enquiry choice (D-34).
- The form checks every field, saves once through the API, shows a confirmation, and keeps what was typed when sending fails. A one-line privacy notice sits above it.
- Enquiries reach the organiser's Setup (ORG-056).

Features: ECO-004, ECO-005, ECO-006, ECO-007 · Status: **verified**. A placeholder photo section ("Photo from Flexon's projects") shows on the demo backend only, until FLEXON supplies photos (part 3).

![Builds](docs/evidence/ECO-004/top-390-light.png) ![Enquiry form errors](docs/evidence/ECO-007/errors-390-light.png) ![Enquiry sent](docs/evidence/ECO-004/sent-390-light.png)

## 2. FLEXON PLAY

**Purpose.** The Sports Hub, public and for players: live scores, tournaments, the match centre with the court's YouTube stream, players, the rules guide, entering and paying, alerts, and Me.

### Navigation and the Play home

- Four destinations: Home, Matches (with the live count), Tournaments, Players. The bell (unread count) and Log in or Me sit in the top bar, which says FLEXON PLAY (D-12, D-15). From 1024 px a side rail replaces the tab bar.
- The Play home: the live-event banner, the "On court now" rail of live and next matches that update live, the Tournaments rail with dates and a places-left bar, and the Champions and Top players rails. Rails slide sideways with snap and a peek of the next card (D-16).

Features: PLAY-001, PLAY-002, PLAY-003, PLAY-004, PLAY-005, NEW-001 · Status: **verified**

![Play home hero](docs/evidence/PLAY-001/hero-390-light.png) ![Champions and Top players rails](docs/evidence/PLAY-004/champions-390-light.png) ![Play home, 1440](docs/evidence/PLAY-001/hero-1440-light.png)

### Finding a tournament

- Tournaments: format chips, Upcoming, Live and Past, tiles with court art or the cover photo, and an empty state.
- The sport switcher: pickleball live, five sports and practice mode "Coming soon".
- The old sport and format pages (`/play/pickleball`, `/play/formats`) redirect to `/play/tournaments` (D-24).

Features: PLAY-006, PLAY-007, PLAY-008, PLAY-009 · Status: **verified** (PLAY-007 and PLAY-008 as redirects, see their evidence READMEs)

![Tournaments, live](docs/evidence/PLAY-009/live-390-light.png) ![Coming soon](docs/evidence/PLAY-006/coming-soon-390-light.png)

### Inside a tournament

- Header and Overview: banner, the Enter button with fee and places, facts, categories or champions. An action bar with fee, places left, closing date and Enter stays in reach.
- Schedule by day with court and time (a message before it is published), Standings per group with qualifiers marked and the official tie-break note, the Bracket with live, result and time boxes, and the Rules tab of this tournament.
- One category picker shared by Schedule, Standings and Bracket, remembered for each person. The view opens on the tab that fits its state.
- Follow sheet (whole tournament or chosen categories), and Partners wanted (players who asked for a partner, by category).

Features: PLAY-010, PLAY-011, PLAY-012, PLAY-013, PLAY-014, PLAY-015, NEW-006, NEW-007, NEW-008, NEW-009 · Status: **verified**

![Overview](docs/evidence/PLAY-010/diwali-overview-390-light.png) ![Standings](docs/evidence/PLAY-012/mixed-3-5-390-light.png) ![Bracket](docs/evidence/PLAY-013/mens-doubles-390-light.png)

### Matches and the match centre

- Matches: Live, Upcoming and Results, grouped by tournament and court, with followed matches pinned first.
- The match centre in one scroll (two panes from 1024 px): scoreboard with game chips, the serving ball and the score call; the momentum strip and the rally feed with rule-based summary lines ("5-point run"); the scorecard with match stats; the court's YouTube stream beside the score.
- Rule events are shown: who serves and receives, ends changed, time-out kind and clock, penalties, retirements, forfeits.
- Follow a match; a court QR link for spectators that opens the match on that court; a share card made on the device.

Features: PLAY-016, PLAY-017, PLAY-018, PLAY-019, PLAY-020, PLAY-021, PLAY-042, NEW-004, NEW-010, NEW-026, NEW-027, NEW-028 · Status: **verified** (NEW-027, the summary engine, by its unit tests: `docs/evidence/NEW-027/README.md`)

![Matches, live](docs/evidence/PLAY-016/live-390-light.png) ![Match centre, live feed](docs/evidence/PLAY-018/m101-live-390-light.png) ![Match centre, 1440](docs/evidence/PLAY-017/m101-1440-light.png)

### Players and the rules guide

- Players sorted by win rate, with search by name or area. A profile shows stats, the Flexon rating, an "On court now" banner, the last five results and the tournaments played with the round reached.
- The pickleball rules guide: court and equipment, how a rally works, scoring with a worked score-call example, ends, time-outs, conduct.

Features: PLAY-022, PLAY-023, PLAY-024, PLAY-041 · Status: **verified**. D-28 is built: a rating is shown as "Not rated yet" until 5 completed matches (`src/features/play/shared/format.ts`; evidence `docs/evidence/SYS-unrated/`).

![Players](docs/evidence/PLAY-022/list-390-light.png) ![Profile](docs/evidence/PLAY-023/profile-390-light.png) ![Rules guide](docs/evidence/PLAY-041/scoring-390-light.png)

### Entering and paying

- Five steps: category (fee and places for each), your details (only the fields the organiser switched on, pre-filled for returning players, with photo, emergency contact and club when asked), verify mobile with a six-digit code, partner (invite by name and mobile with a 48-hour hold, or "Find me a partner instead"; a team for leagues), then pay.
- Singles skip the partner step (four steps).
- Pay through the Razorpay flow (UPI, card, net banking; on phones UPI hands off to a payment choice, on desktop a QR). Success gives a ticket with the entry number, receipt and GST invoice.
- A full category offers the waitlist with the position, and promotion. A partner confirms from their link.

Features: PLAY-026, PLAY-027, PLAY-028, PLAY-029, PLAY-030, PLAY-031, PLAY-032, PLAY-033, PLAY-034, PLAY-043, PLAY-044, NEW-025 · Status: **verified**. Payments are mocked (L-14); the GST invoice prints "To be added" for the GSTIN (A-11).

![Category](docs/evidence/PLAY-026/category-390-light.png) ![Checkout](docs/evidence/PLAY-031/checkout-390-light.png) ![Entry ticket](docs/evidence/PLAY-032/ticket-390-light.png)

### Log in, alerts and Me

- One log-in entry: a mobile or email first, routed by what it is registered as, with a role picker for Player, Team owner, Organiser or referee. Players get a code by WhatsApp or SMS, or by email. The code input autofills (one-time-code, WebOTP where the browser has it). On the mock a labelled demo helper fills the code (questions-log 9).
- Alerts newest first, with unread markers and links. Browser notifications are asked for right after the first Follow, with one line on why (questions-log 12).
- Me: name and verified mobile, my entries with status, receipt and invoice, following with unfollow, withdraw with the refund under the tournament's policy, edit my details and photo, change my mobile with a new code, and the partner hold countdown with "Resend link".

Features: PLAY-025, PLAY-035, PLAY-036, PLAY-037, PLAY-038, PLAY-039, PLAY-040, PLAY-045, PLAY-046, NEW-002, NEW-020, SYS-024 · Status: **verified** (NEW-020 also covers the organiser and owner logins)

![Log in](docs/evidence/PLAY-035/login-390-light.png) ![Alerts](docs/evidence/PLAY-025/list-390-light.png) ![My entries](docs/evidence/PLAY-038/entries-390-light.png)

## 3. Referee

**Purpose.** One phone per court. The referee logs in with the court number and its 4-digit PIN, sees only their own court, and scores the live match by tapping the side that won the rally (L-11, L-12). It keeps working with no signal.

### Log in and court states

- Pick the court and enter its PIN. Wrong PINs lock that court on that device for 1, 5, 15, then 60 minutes; other devices and live sessions are never blocked (D-C34).
- Locked and empty states: the next match not started yet, or nothing scheduled on the court.
- A printable court QR that opens that court's PIN screen.

Features: REF-001, REF-002, NEW-003 · Status: **verified**

![Referee log in](docs/evidence/REF-001/login-390-light.png) ![Waiting for the match](docs/evidence/REF-002/locked-390-light.png) ![Court QR](docs/evidence/NEW-003/print-390-light.png)

### Before the first rally

- A pre-match check: court, category, both sides, format, first server and connection.
- Toss, choice, starting ends and each team's starting server; the starting server again between games.

Features: NEW-023, REF-013 · Status: **verified**

![Pre-match check](docs/evidence/NEW-023/check-390-light.png) ![Match started](docs/evidence/REF-013/started-390-light.png)

### Scoring

- Two half-court tap areas with names and the serving marker, and the big score call. A tap updates serve, server number and call by the official rules.
- Undo names the event it removes, and "Undo to" goes back further, naming every event it removes.
- Time-outs by kind and allowance (standard 2, or 3 for games to 21; medical, referee, equipment) with a clock and a 15-second warning. Conduct penalties: verbal warning, technical warning, technical foul with the point change.
- Change of ends at the end-change point and between games, with a 1-minute clock; the tap areas swap.
- The screen stays on for the whole match (wake lock), with advice when the browser refuses.

Features: REF-003, REF-004, REF-005, REF-006, REF-014, REF-015, REF-016, REF-018, NEW-021, NEW-024 · Status: **verified**

![Scorer](docs/evidence/REF-003/scorer-390-light.png) ![Change of ends](docs/evidence/REF-014/change-ends-390-light.png) ![Penalty](docs/evidence/REF-016/form-390-light.png)

### No signal, and two devices

- With no signal the badge turns to Offline and each rally is saved on the phone and counted. Back online, saved rallies send in order and the screen says Synced. A conflict (the organiser changed the match meanwhile) sets the saved rallies aside.
- After a reload the scorer resumes. Only one device scores a match; "Score on this phone instead" takes over with the court's PIN (D-C35, D-C41).

Features: REF-007, REF-008, REF-012 · Status: **verified**

![Offline](docs/evidence/REF-007/offline-390-light.png) ![Synced](docs/evidence/REF-008/synced-390-light.png) ![Take over with the PIN](docs/evidence/REF-012/takeover-pin-390-light.png)

### Ending a match

- Slide to confirm the result (with a keyboard and screen-reader equivalent). It locks the match and updates standings and bracket. Only organisers can correct it afterwards.
- Retire a side, or a player whose partner plays on, with the reason.
- After confirming, the referee stays on their court and sees the next match. An organiser can open the scorer from Today or match control and returns there on close.

Features: REF-009, REF-010, REF-011, REF-017, NEW-022 · Status: **verified**

![Slide to confirm](docs/evidence/NEW-022/dialog-390-light.png) ![Result locked](docs/evidence/REF-009/final-390-light.png) ![Next match](docs/evidence/REF-010/next-390-light.png)

## 4. Organiser

**Purpose.** FLEXON runs every tournament from here (FLEXON is the only organiser in v1, L-07): the day's court board, match control, creating and running tournaments, entries and money, and setup. Organisers log in with a work email code and must be on the allow-list.

### Log in and navigation

- Work email and a six-digit code, with a switch to the referee login. Unlisted emails get the same answer as listed ones (SEC-06).
- Top bar with the organiser's name; tabs Today, Tournaments, Entries (with the review count), Setup; a side rail on wide screens.

Features: ORG-001, ORG-002 · Status: **verified**

![Organiser log in](docs/evidence/ORG-001/login-390-light.png) ![Navigation, 1440](docs/evidence/ORG-002/nav-1440-light.png)

### Today: the court board

- Day tiles (Played, On court, Next start, Schedule), then every court at once with its state (free, called, warming up, live, awaiting confirm), score or next match, referee and stream.
- "Up next" with one action to start a match on a free court, and "Needs you": walkover available, referee offline, court idle, entry to review, lineup missing at the start of a tie.
- Check-in at the desk; the board shows who has arrived. On wide screens an activity log drawer and a command palette. A read-only full-screen board for a venue screen.

Features: ORG-003, ORG-004, ORG-055, ORG-070, NEW-013, NEW-014, NEW-015, NEW-016, NEW-017, NEW-019 · Status: **verified**

![Court board, 1440](docs/evidence/ORG-004/board-1440-light.png) ![Court board](docs/evidence/NEW-013/board-390-light.png) ![Venue board, 1440](docs/evidence/NEW-019/board-1440-light.png)

### Match control

- Scoreboard, status steps (Scheduled, Live scoring open, Completed locked) and the actions of each status.
- Call to court, start and open scoring, move (new time and court, clash check, lineup window recalculated for league ties, alerts), award a walkover, late-arrival forfeits from the call (game at 10 minutes, match at 15, D-22), extend the call.
- Suspend and resume a live match (rain, light, safety) with score, server and time-outs kept. Correct a completed result with a reason. History of every change.

Features: ORG-005, ORG-006, ORG-007, ORG-008, ORG-009, ORG-010, ORG-066, ORG-075 · Status: **verified**

![Match control, live](docs/evidence/ORG-005/live-390-light.png) ![Move match](docs/evidence/ORG-007/sheet-390-light.png) ![Suspended](docs/evidence/ORG-075/suspended-390-light.png)

### Creating a tournament

- Tournaments list: Live, Upcoming, Past, tiles that show the next step; duplicate a past tournament as a new draft.
- The six-step wizard: type (Singles, Doubles, League), details, photos (cover with a 16:9 crop and up to 12 gallery photos), categories with limits, fees and eligibility (gender, rating ceiling, age group), format (stage, groups, qualifiers, scoring, games, win by 2 or golden point, time-outs, third place, rest between matches), the entry form, then review and Publish.
- The form builder: each field Required, Optional or Not asked; your own questions; entry controls (dates, approval, waitlist, Razorpay, refund policy); a preview of exactly what a player will see.

Features: ORG-011, ORG-012, ORG-013, ORG-014, ORG-015, ORG-016, ORG-017, ORG-018, ORG-019, ORG-020, ORG-021, ORG-060, ORG-068, ORG-072, ORG-077 · Status: **verified**

![Tournaments](docs/evidence/ORG-011/upcoming-390-light.png) ![Form builder](docs/evidence/ORG-017/fields-390-light.png) ![Photos](docs/evidence/ORG-060/photos-390-light.png)

### A tournament's overview and registration

- Header and tabs: Overview, Registration, Players or Teams, Draw, Schedule.
- Overview: six-step progress where only the next step has a button; close and reopen entries; the set-up summary, editable after publishing; publish results, mark completed and record champions; postpone or cancel (alerts to everyone entered, refunds in one step); announcements to entrants and followers; history with filters; CSV export; printable sheets (draw, schedule by court, match scoresheet).
- Registration: open or closed, entries against places, dates, the form (editable after publishing), and the registration-open page with the public link, Copy link and Share on WhatsApp. Photos editable after publishing, with match-day photos after the event.

Features: ORG-022, ORG-023, ORG-024, ORG-025, ORG-026, ORG-027, ORG-057, ORG-061, ORG-062, ORG-069, ORG-073, ORG-074, ORG-076, ORG-078 · Status: **verified**

![Six-step progress](docs/evidence/ORG-023/progress-390-light.png) ![Registration is open](docs/evidence/ORG-061/published-390-light.png) ![Printable scoresheet](docs/evidence/ORG-078/scoresheet-390-light.png)

### Players and teams

- Players tab: entries by category with seed and status; add a desk entry marked paid at the desk; edit an entry (partner, waitlist, withdraw with a refund); pair up players who asked for a partner; waitlist and promotion; withdraw an entry from a category in play; set the seed order (Flexon rating by default, then by hand).
- Teams tab for leagues: teams with owner, mobile and an access switch; add a team; assign an owner with a WhatsApp invite; edit any team and its squad.
- A players directory: find any player, edit their details, see their entries, payments and team.

Features: ORG-028, ORG-029, ORG-030, ORG-031, ORG-032, ORG-033, ORG-034, ORG-035, ORG-036, ORG-064, ORG-067, ORG-071 · Status: **verified**

![Players tab](docs/evidence/ORG-028/md35-390-light.png) ![Teams tab](docs/evidence/ORG-033/teams-390-light.png) ![Players directory](docs/evidence/ORG-064/list-390-light.png)

### Draw, schedule and league

- Draw: groups and qualifiers, generate and generate again, swap two entries, confirm; the knockout bracket from the groups (group winners meet runners-up from another group), editable by hand; a seeded bracket with byes for knockout-only categories.
- Schedule: build from the first match time, match length and courts; move any slot with clash warnings; publish, then Move, Live and Done.
- League: generate ties and their matches, record tie results, the league table, and playoffs from the top four.

Features: ORG-037, ORG-038, ORG-039, ORG-040, ORG-041, ORG-042, ORG-043, ORG-044, ORG-054, ORG-063 · Status: **verified**

![Draw, two groups](docs/evidence/ORG-037/two-groups-390-light.png) ![Knockout](docs/evidence/ORG-040/knockout-390-light.png) ![Published schedule](docs/evidence/ORG-043/published-390-light.png)

### Entries and money

- Money tiles (Collected, Razorpay fees, Refunded) and places taken per category, for a chosen tournament or all.
- To review and Confirmed: approve or reject entries and league team entries (an approved team entrant becomes the team owner); review owners' lineups; batch actions (approve, refund, message several rows).
- Refunds with one tap through Razorpay.

Features: ORG-045, ORG-046, ORG-047, ORG-048, ORG-065, NEW-018 · Status: **verified**

![Entries money](docs/evidence/ORG-045/diwali-390-light.png) ![To review](docs/evidence/ORG-046/review-390-light.png) ![Refunds](docs/evidence/ORG-048/list-390-light.png)

### Setup

- Courts and referees: a referee per court and New PIN (guessable PINs refused, D-C34). Live streams: a YouTube link per court. Login codes: email, WhatsApp and SMS with their cost per code. Payments: the Razorpay account, fee, invoices and refunds summary.
- Enquiries from Builds, Events and Venues, with a "new" flag.
- FLEXON home (`/organiser/setup/home`): the four businesses in order, each with its picture, status (in the home's words: Open now, Taking enquiries, Coming soon), line, Edit and move buttons; PLAY is always first. Saves show in Recent changes and on an open home with no reload (D-32, D-34).

Features: ORG-049, ORG-050, ORG-051, ORG-052, ORG-053, ORG-056, ORG-HOME · Status: **verified**

![Courts and referees](docs/evidence/ORG-050/courts-390-light.png) ![Login codes](docs/evidence/ORG-052/logins-390-light.png) ![Enquiries](docs/evidence/ORG-056/list-390-light.png)

## 5. Team owner

**Purpose.** For league teams. The owner logs in with the mobile the organiser registered and a WhatsApp code, and manages only their own team: next tie, lineup, squad, fixtures and table, and the team fee (L-13).

### Log in and access

- Registered mobile and a WhatsApp code; links to the organiser view and the Sports Hub. Top bar "Team owner" with the owner's name; tabs Next tie, Squad, Fixtures, Payments.
- Own team only: access paused by the organiser, or a mobile that is not registered, get a clear state.

Features: OWN-001, OWN-002, OWN-017 · Status: **verified**

![Owner log in](docs/evidence/OWN-001/login-390-light.png) ![Access paused](docs/evidence/OWN-017/paused-390-light.png)

### Next tie and the lineup window

- Both crests, time and court, and a notice when the organiser moved the tie.
- A countdown ring and the window's states: before it opens (30 minutes before the tie), open with time left, closed, missed.
- Your lineup summary with the submitted time, hidden from the other team until the start; after the start both lineups show and the matches link to the match centre.

Features: OWN-003, OWN-004, OWN-005, OWN-006 · Status: **verified**

![Next tie](docs/evidence/OWN-003/next-tie-390-light.png) ![Window open](docs/evidence/OWN-004/open-390-light.png) ![After the start](docs/evidence/OWN-006/started-390-light.png)

### Lineup

- Pick two players for each tie match from the squad, with a counter. A player may play one doubles match plus the mixed doubles.
- Submit, change until the start, locked at the start.

Features: OWN-007, OWN-008, OWN-009 · Status: **verified**

![Pick lineup](docs/evidence/OWN-007/picking-390-light.png) ![Locked](docs/evidence/OWN-009/locked-390-light.png)

### Squad

- Player cards with photo and category, "In lineup" tags and the league's limits. Edit a player (photo, name, plays in Men's or Women's, Remove). Add a player, who is invited on WhatsApp.

Features: OWN-010, OWN-011, OWN-012 · Status: **verified**

![Squad](docs/evidence/OWN-010/squad-390-light.png) ![Add player](docs/evidence/OWN-012/add-390-light.png)

### Fixtures and table

- The season's ties as cards to swipe, and the league table (P, W, L, Pts) with the playoff places marked.

Features: OWN-013, OWN-014 · Status: **verified**

![Fixtures](docs/evidence/OWN-013/fixtures-390-light.png) ![League table](docs/evidence/OWN-014/table-390-light.png)

### Payments

- Team fee payment through the Razorpay flow, with receipts and the GST invoice.

Features: OWN-015, OWN-016 · Status: **verified**

![Fee due](docs/evidence/OWN-015/due-390-light.png) ![Receipt](docs/evidence/OWN-016/receipt-390-light.png)

## 6. Cross-cutting

### Foundation, shell and routes

- Expo (SDK 58), Expo Router, TypeScript strict, NativeWind, react-native-svg, Reanimated: one codebase for the web app now and iOS and Android later (L-02).
- The shell: top bar, bottom tab bar, side rail from 1024 px, multi-column and two-pane layouts (D-02). The theme follows the device, with a remembered switch in Me and Setup (D-03).
- Sessions, roles and route guards: each role view sends a missing or wrong session to its own login and returns after it.
- Static export served by nginx, with `routes.conf` for the dynamic routes and the `/admin` redirect to `/organiser` (C-03). Loading, empty, error and not-found states.

Features: SYS-001, SYS-003, SYS-004, SYS-021, SYS-026, SYS-030, SYS-038 · Status: **verified** by unit and build checks (route loads, the `/admin` redirect, the theme override and the not-found view are also checked by `e2e/smoke.spec.ts`)

![Scaffold: home](docs/evidence/SYS-scaffold/home-390-light.png) ![Scaffold: Play, 1440](docs/evidence/SYS-scaffold/play-1440-light.png)

### Design system and `/_catalogue`

- The approved look is Original+ (D-17; the law is `docs/design/APPROVED.md`): near-black, court blue `#1F4FD1`, ball yellow `#DDF33B`, live red; Big Shoulders Display for display and scores, Instrument Sans for text, tabular figures for numbers; pills for controls, square tiles; motion only when it carries information (D-19).
- Every visual value is a token in `src/theme/tokens.ts`, grouped by style so another style can be added without touching screens. Screens use semantic classes only.
- The kit (`src/ui/`): buttons, segments, tabs, chips, tags, rows, inputs, option cards, switch, step bar, sheet, toast, code and PIN boxes, court art, the scorer half court, the ball and the icons. Every component is shown in every state at `/_catalogue`, in light and dark.

- Final critique fixes (D-34): figures under 24 px (game columns, table cells, small score boxes) are Instrument Sans 700 tabular, so "11" never reads "II"; every table has one difference column, point difference, labelled "+/-"; the tile press is `motion.pressScale` (0.97).

Features: SYS-002, SYS-005, SYS-006, SYS-007, SYS-008 · Status: **verified** by unit and build checks (catalogue and comparison with the approved design in `docs/evidence/SYS-kit/`)

![Scoreboard against the approved design](docs/evidence/SYS-kit/compare-scoreboard-390-light.png) ![Tile against the approved design](docs/evidence/SYS-kit/compare-tile-390-light.png)

### Rules engine (official rulebook basis)

- Pure TypeScript engines in `src/lib/` (no I/O, time passed in): scoring by replaying the rally log, standings, draw and knockout, schedule, lineup window, entries, money, rating, format.
- They follow the 2026 USA Pickleball Official Rulebook, Global Pickleball Federation Edition, which the Indian Pickleball Association links as its official rulebook (`docs/rules/rules-analysis.md`). Doubles best of 3 to 11 with side-out scoring, singles one game to 15 with rally scoring, win by 2 (golden point optional), end changes, toss and starting servers, time-outs by target and kind, conduct penalties, retirements and forfeits (D-23). Round-robin tie-breaks in the official order only (D-21); late arrival as the official game and match forfeits (D-22).
- Built from the rules gap list: G-01 to G-08, G-13, G-14, G-16 (D-23); G-10's suspend and resume (D-C24); G-11 and G-12 (D-21); G-18 printable scoresheet and G-22 eligibility (D-26, D-C26).
- Not modelled (rules-analysis section 5 and open questions C-01 to C-11): challenges to the head referee (G-09), notes for formats outside the official options (G-15), best of 5 and the 7-point game in the wizard (G-19), fault and replay reasons (G-20), paddle and apparel check (G-21), line judges (G-23), double elimination (G-24), penalties carried to the next match and ejection (G-25), both sides absent at the call, the adaptive two-bounce allowance, warm-up minutes.
- Where the rulebook is silent the build chose a reading that FLEXON must confirm (open question A-07).

Features: SYS-015, SYS-016, SYS-017, SYS-018, SYS-019, SYS-020, SYS-029, SYS-032, SYS-033, SYS-034, SYS-062, SYS-063 · Status: **verified** by unit tests (`src/lib/**`)

### Data contract and mock backend

- Zod schemas in `src/contract/` are the single source of truth; types are `z.infer` (L-05). `src/api/client.ts` holds `apiSpec`: 156 methods in 18 namespaces (the eighteenth is `site`, the FLEXON home's businesses), each with its input, output, access list and added errors, plus one mock-only method (`auth.demoCodeHint`).
- The mock (`src/api/mock/`) runs every call through one edge: latency, network switches, input schema, the clock's own work, the access list, the handler, the output schema (D-C13). It enforces the roles exactly as RLS must (`src/api/mock/__tests__/roles.test.ts`) and the six state machines of `docs/state-machines.md`.
- It keeps the store through the storage interface and shares it between tabs with `BroadcastChannel`, so a referee tab, an organiser tab and a public tab work together in one browser (D-C14). Each tab keeps its own session (`sessionStorage`), so one role's login never signs another tab out (matchday fixes D2, D3). This is a mock-only choice; whether the real backend keeps it is open question D-15 (part 2). It has the message outbox, alerts, the audit log, Razorpay orders, captures, receipts, GST invoices and refunds, and photo uploads with resize.
- `globalThis.__FLEXON_MOCK__` (`mockControls`) drives it from Playwright or the browser console: `reset`, `flush`, the clock (`freeze`, `set`, `setVenueTime`, `advance`), the ticker, the network (`setLatency`, `setOffline`, `setServerError`, `failNext`), payment outcomes, `session.actAs` and `session.call`, the link tokens, and snapshots. Details: `src/api/mock/README.md`.

Features: SYS-009, SYS-010, SYS-011, SYS-012, SYS-013, SYS-022, SYS-023, SYS-027, SYS-028, SYS-036, SYS-039, SYS-060, SYS-061 · Status: **verified** by unit and build checks

### Offline scoring

- Every referee tap is written to storage first (IndexedDB on the web, AsyncStorage on native), with a client id and sequence number, then sent in order in batches of up to 200 and acknowledged by `lastSeq`. Nothing is counted twice when the signal returns; a conflict with an organiser change sets saved taps aside (state machine 6).
- Taps are stamped with the backend's clock offset from `system.now`, kept for offline reloads (D-C41). Logout and the end of the referee's day clear what the phone keeps, unless something is unsent (D-C36).

Features: SYS-014, SYS-040 · Status: **verified** by unit tests (the screens are verified by REF-007, REF-008 and REF-012, and by matchday step 6)

### Security posture

- The security review (`docs/security-review.md`) rated the whole **medium risk**: the frontend is in good shape, and the planned backend is not ready for go-live until the "Must do before go-live" list in part 2 is built.
- Fixed in the frontend: capped code requests with no account enumeration, the escalating PIN lockout and weak-PIN rule, a server-issued scorer token bound to the session, read-only private realtime channels, an explicit adapter for every build (the Supabase bundle carries no mock), security headers for nginx (CSP with script hashes, HSTS, nosniff, referrer and permissions policies, no framing), session lengths by role, CSV formula injection, a safe login redirect, upload and queue hardening, and privacy notices with a draft `/privacy` view.
- Role enforcement (HRD-001): `src/api/mock/__tests__/roles.test.ts` and `security.test.ts` call every method as every role and check each refuses the wrong one; the route guards are SYS-038.

Features: HRD-001 · Status: **verified** by unit tests

### Installable web app (PWA)

- `scripts/postexport-pwa.mjs` writes the manifest, icons and the service worker after export, with an offline shell; "A new version is ready" applies a waiting service worker (`useAppUpdate()`). Checked by `e2e/smoke.spec.ts` (manifest, service worker, cached shells offline). The service worker does not precache the home's `.mp4` loops and leaves range requests to the network.
- **Not built:** web push for follows (NEW-011: no push subscription code in `src/`) and the install prompt, unread count on the icon and reopen-where-you-were (NEW-012).

Features: SYS-025 · Status: **verified** by unit and build checks · NEW-011, NEW-012 · Status: **open** (not built)

### Accessibility

- Kit rules (CLAUDE.md rule 10, APPROVED.md rule 8): touch targets at least 44 px, a role and label on every control, visible focus, announced errors, 4.5:1 text contrast and 3:1 control outlines in both themes, reduced motion respected. Slide to confirm has a keyboard and screen-reader equivalent (NEW-022).
- **axe-core 4.14.1**, WCAG 2.1 A and AA rules, on 22 routes (visitor, organiser, referee and team owner) at 390 and 1440 in light and dark: **0 serious or critical violations** the spec gates on, down from 132 gating nodes before the hardening passes. The spec is `e2e/features/SYS-a11y.spec.ts` and stays in the suite.
- **Keyboard:** every visible control on the 22 routes is reached by Tab, with a 2 px focus ring and a name; sheets trap focus and return it to the opener; Enter opens card and row links (27 of 31 links checked; the other four do not change the URL by design).
- **Left:** axe's label-in-name heuristic flags 280 nodes on 16 routes, each of which passes the spec's own check of the visible text; WCAG 2.2 target size, 200% zoom and 320 px reflow, screen reader passes with VoiceOver or TalkBack, and some routes (entry flow, Me, alerts, organiser setup, owner squad, fixtures and payments) are not in the scan yet (`docs/accessibility.md`).

Features: SYS-031 · Status: **verified**

### Performance

Measured in the hardening pass and again after the new home (`docs/performance.md`): first-load JavaScript is the `<script src>` files of the exported `index.html`, gzip level 9; LCP and CLS at 390x844, DPR 2, 4x slower CPU, Fast 3G, cold loads, median of 3.

| What | Result |
|---|---|
| First-load JavaScript of `/`, Supabase (production) build | **619 KiB** gzip (618.6), 508.6 KiB brotli. Budget: about 620 KiB |
| First-load JavaScript of `/`, mock build (the review web app) | 700.2 KiB gzip; about 79 KiB of the mock build is the mock backend and seed, which production does not carry |
| Fonts | 404 KiB of TTF down to 83 KiB of self-hosted WOFF2 subsets |
| CLS on `/` | **0** (was 0.42) |
| LCP on `/` at 390 | **3.4 s** (PLAY's still, drawn in the static page) |
| Before the hardening, mock | 868 KiB gzip on first load of `/` |

Left: TBT of about 1.3 to 1.8 s at 4x CPU and LCP on `/play` of about 8.3 s on Fast 3G (measured in the hardening pass) both come from running the JavaScript before the live view can draw. Loading the mock with a dynamic `import()` and a lighter web animation layer are the levers (`docs/performance.md`, "What is left").

Features: HRD-002 · Status: **verified**

### Native readiness

- `EXPO_PUBLIC_API_ADAPTER=mock npx expo export -p ios -p android` bundles without error: iOS 2,278 modules, Android 2,274, each a Hermes bundle of about 7 MB. No web-only import breaks the native build. Nothing has been run on a device or simulator.
- Already in place: storage (AsyncStorage), fonts, theme, art sizes, date field, sharing, gesture root, deep-link scheme.
- Web-only today, with the native work named: wake lock (`expo-keep-awake`), photo picking and resize, downloads and clipboard, WebOTP and Paste, browser notifications (push with `expo-notifications`), the YouTube player, printing, absolute links, the Razorpay native SDK, referee drafts in `localStorage`. The 13-step work list to ship iOS and Android is in `docs/native-readiness.md`.

Features: HRD-003 · Status: **verified** (readiness report; native builds not run on a device)

### Matchday simulation

- Six journeys across roles in one run, one browser with five tabs sharing one mock store (organiser, players, team owner, Court 4 referee, public viewer): publish a doubles event with a cover photo and a league; players enter and pay (UPI, card, net banking), find-me-a-partner, a desk entry, the waitlist; approve, close entries, draw with a swap, build and publish the schedule; a lineup inside the 30-minute window, hidden from the other team; the organiser moves the tie and owner and followers are alerted; call, start, the referee scores offline and syncs; the viewer sees every rally once with no reload; confirm, standings, bracket, results and champions on Play home.
- **8 of 8 steps pass at 390 and at 1440** (`docs/evidence/_matchday/results-390.json`, `results-1440.json`). The first run passed 7 of 8; its defects were fixed: D1 (a tie move now alerts players and followers), D2 and D3 (one session per tab), D4 (schedule day labels), D5 (a hydration error). The report of the first run, with the defects and observations, is `docs/evidence/_matchday/report.md`.

Features: MD-001, MD-002, MD-003, MD-004, MD-005, MD-006 · Status: **verified**

### Not built, or not complete

- Every view checked at four sizes (HRD-004): the evidence covers three (390, 768, 1440); the fourth (360) waits for FLEXON (A-14). Status: **built**.
- Web push for follows (NEW-011) and the install prompt (NEW-012): **open**, not built (above).
- Passkeys for organisers and owners (NEW-029): **open**, proposed only; it adds to the login list of L-11 and needs a decision (A-10).

---

# Part 2. For the backend engineer

`README.md` is the detailed engineer's guide. This part is the map.

## How to run it

From this folder, with Node 22 (`.nvmrc`). Playwright 1.63.0 needs its own Chromium: on a new machine run `npx playwright install chromium` once.

```bash
npm ci                                       # exact versions
npm run web                                  # dev server on the mock adapter
npm run verify                               # typecheck, lint, unit tests, web export: VERIFY PASS or FAIL
EXPO_PUBLIC_API_ADAPTER=mock npm run build:web
npm run serve                                # dist/ on http://127.0.0.1:4321 with the nginx URL rules
npm run e2e                                  # Playwright at 390x844, 768x1024, 1440x900 (mock build only)
```

```powershell
npm ci; npm run web
npm run typecheck; if ($?) { npm run lint }; if ($?) { npm test }; if ($?) { $env:EXPO_PUBLIC_API_ADAPTER = "mock"; npm run build:web }
npm run serve
npm run e2e
```

Demo logins on the mock (`src/api/mock/README.md`): organiser `ops@flexonventures.in`; player and owner Aarav Sen `+91 98300 12345` (owner of Salt Lake Smashers) or Kabir Mehta `+91 98300 22211` (owner of New Town Dinks); player Tanvi Shah `+91 98300 40097`, or any new mobile; referee Court 1 to 4 with PIN 2580. A labelled demo helper fills the code or PIN. It never exists on the Supabase adapter (`auth.demoCodeHint` is mock-only).

To study the mock: open three tabs (organiser on Today, referee on a court, a visitor on the match centre) and drive it from the console with `globalThis.__FLEXON_MOCK__`, for example `network.setOffline(true)` on the referee tab, `clock.advance(600000)` to pass the 10-minute forfeit, or `payments.setNextOutcome('failed')` before paying. Each tab keeps its own session, so the three can be three roles.

Without installing anything, use the review links (one per role) at the start of this document: the same build, as one private claude.ai artifact (D-27, D-30). The Demo dock (one-tap role logins, Go to, matchday controls) is built for the mock adapter only and shows in a tab opened with `#tools`; it is not in the Supabase bundle. Downloads (CSV export, QR code, printable sheets) do not work inside the claude.ai artifact viewer; check them on a real deploy or on `npm run serve`.

## How the frontend talks to the backend

| Piece | Where | What the backend must match |
|---|---|---|
| ApiClient | `src/api/client.ts` (`apiSpec`) | Every method takes one input and resolves to `Result<T>`: `{ ok: true, data }` or `{ ok: false, error }`, never a throw for a failure it can name. `error.code` is one of 35 codes in `src/contract/errors.ts`, with `field` and `params`. |
| Adapters | `src/api/index.ts` | `EXPO_PUBLIC_API_ADAPTER` (`mock` or `supabase`), required for `build:web`; the Supabase bundle holds no mock (SEC-07, SEC-08). |
| Contract | `src/contract/**` (Zod) | Parse every input in the RPC or Edge Function, and every answer with the method's output schema in the adapter. |
| Hooks | `src/api/hooks/` | `useApiQuery`, `useApiInfiniteQuery`, `useApiMutation` over TanStack Query, keys `[namespace, method, input]`; a write refetches the namespaces it can change (D-C15). `useRallyQueue` for the scorer, `useSession`. |
| Realtime | `api.realtime.subscribe(channel, handler, onError)`, `onStatus` | 7 channel families (`match:`, `court:`, `tournament:`, `alerts:`, `team:`, `organiser:`, `site:home`). Every payload is checked against `channelEventSchemas`. Every channel private, clients listen only, events sent server-side (SEC-05). |
| Storage | `src/storage/` | IndexedDB on the web, AsyncStorage on native, memory in tests. Holds the session copy (no tokens), the rally queue and the court cache. The mock keeps one session per browser tab (`sessionStorage`); that is a mock-only choice (question 38). |
| Media | `src/api/media/` | Photos resized on the device, then `media.upload`; the server re-checks and re-encodes. |

## What to build

The plan is written in the stub: every method of `src/api/supabase/**` throws `NotImplemented` today and carries a comment naming its tables, RPC or Edge Function, access rule and realtime channel. `docs/api-contract.md` prints them all (regenerate with `npm run docs:api`). `docs/supabase-schema.sql` is the draft: 44 tables (with `site_businesses`), 55 policy drafts (RLS and storage), 11 functions (helpers such as `is_organiser`, `owns_team`, `referee_court`), append-only `match_events` and `audit_log`, storage buckets (with `site-media`), and 25 `TODO(engineer):` notes.

Build order that unblocks views soonest (README step 6): `system.now` and `auth`; public reads with realtime; `scoring` and `organiser`; `entries` and `payments`; then the rest.

| Stub file | Methods | Edge Functions named in the stub | Main tables |
|---|---|---|---|
| `auth.ts` | 8 | `request-code`, `verify-code`, `referee-login` | `users`, `organisers`, `code_requests`, `court_pins`, `court_pin_attempts`, `referee_sessions` |
| `setup.ts` | 11 | `set-court-pin` | `courts`, `court_pins`, `settings`, `organisers` |
| `scoring.ts` | 7 | `claim-scorer`, `submit-score`, `confirm-result`, `describe-undo` | `match_events`, `scorer_locks`, `referee_presence` |
| `matches.ts` | 16 | `move-match`, `award-walkover`, `award-forfeit`, `correct-result`, `match-feed`, `match-stats` | `matches`, `match_corrections`, `audit_log` |
| `organiser.ts` | 2 | `day-board` | views over `matches`, `courts`, `referee_presence` |
| `tournaments.ts` | 14 | `announce` | `tournaments`, `categories`, `registration_forms`, `tournament_photos`, `champions` |
| `entries.ts` | 16 | `create-entry`, `resend-partner-link` | `entries`, `entry_players`, `partner_invites` |
| `payments.ts` | 14 | `create-order`, `razorpay-webhook`, `process-refund`, `refund-quote`, `gst-invoice`; `verify-payment` is named in the README (Razorpay section), not yet in the stub | `orders`, `payments`, `refunds`, `razorpay_events` |
| `teams.ts` | 23 | `generate-ties`, `generate-playoffs`, `league-table`, `submit-lineup` | `teams`, `squad_members`, `ties`, `lineups`, `league_settings` |
| `draw.ts` | 9 | `generate-draw`, `swap-draw`, `set-knockout-side` | `draws` |
| `schedule.ts` | 4 | `build-schedule`, `move-slot` | `schedule_drafts`, `matches` |
| `players.ts` | 11 | `request-mobile-change`, `confirm-mobile-change`, `change-mobile` | `players`, `player_contacts` |
| `alerts.ts` | 10 | `notify` (into `outbox`, then a sender) | `alerts`, `follows`, `push_subscriptions`, `outbox` |
| `media.ts` | 3 | `media-upload` | `media`; buckets `tournament-media`, `squad-photos`, `entry-photos` |
| `enquiries.ts` | 3 | `create-enquiry` | `enquiries` |
| `site.ts` | 3 | none: RPCs `update_site_business`, `reorder_site_businesses` | `site_businesses`; `media` (`site_photo`); bucket `site-media`; channel `site:home` |
| `audit.ts`, `system.ts`, `realtime.ts` | 1 each | none | `audit_log`; `settings` (venue clock) |

### New since the first draft: the FLEXON home (`site`)

The home's four businesses are data the organiser edits (D-31, D-32, D-34). In the contract:

- `site.getHome` (anyone, no login): the four businesses in the organiser's order: key, title, one line (at most 140 characters), status (`active`, `enquire`, `coming_soon`), picture and optional button label. Backend: a select on `site_businesses` ordered by `position`, with each `photo_media_id`'s public URL from the `site-media` bucket.
- `site.updateBusiness` (organiser): saves one business. FLEXON PLAY stays `active` (`play_status_locked`, also a check constraint). A `photoId` must be a `site_photo` of that business (`validation` on `photoId`). Backend: security-definer RPC `update_site_business`, writing `audit_log` (`site_edit`, before and after).
- `site.reorderBusinesses` (organiser): the four keys in a new order, each once. Backend: RPC `reorder_site_businesses`, one statement (the `position` unique constraint is deferred), `site_edit` logged.
- Channel `site:home`: anyone may listen, nobody may send; broadcast from a trigger on `site_businesses`, so an open home, Builds, Events, Venues and the Play rail update with no reload.
- Table `site_businesses` (key `play`, `builds`, `events` or `venues`; `position` 1 to 4; title, line, status, `photo_media_id`, `action_label`, `updated_by`), seeded with the four of `reference/docs/ecosystem.jpg`: PLAY `active`, the other three `enquire`. Read policy for `anon` and `authenticated`; write for organisers only.
- Media purpose `site_photo` (organiser only, for a business key) in the `site-media` bucket, public read.

Four points to settle with it:

- **Enquiries for a Coming soon business must be refused on the server.** The web app hides a Coming soon business from the enquiry form and its view shows no form (D-34), but neither the contract nor the mock refuses `enquiries.create` for a pillar whose business is `coming_soon`. `create-enquiry` should read `site_businesses` and refuse it, with the error code added to the contract (schema, client, mock, stub and doc together).
- **Loop upload is a future field** (open question D-16). The 4.5-second picture loops are web app assets (`assets/video/home`), shown only while a business keeps its shipped still. A later `loop` field would need a `site_video` media purpose (short muted MP4, a size and length limit, a poster from the picture) and `site.updateBusiness` taking a `loopId`, logged as `site_edit`.
- **Per-tab sessions are a mock-only choice** (open question D-15). The mock keeps one session per tab so one browser can be organiser, referee, owner and player at once (matchday D2, D3). Supabase Auth shares one session across tabs by default: a referee who logs in on a shared laptop would replace the organiser's session in every tab. Keep one person per browser, or keep the referee's court session per tab.
- **Who may edit the home** is every organiser on the allow-list today (part 3, question 40).

The four Edge Function groups that carry the most trust:

- **Login codes.** `request-code` and `verify-code`: Supabase Auth OTP by SMS, WhatsApp or email, with `CODE_POLICY` (6 digits, 5 minutes, 5 attempts, 3 resends 30 seconds apart) and the SEC-01 caps per destination and per IP. Owners are checked against `teams.owner_mobile` and `is_access_on`, organisers against the allow-list, with the same answer for unlisted ones.
- **Court PIN.** `referee-login` compares the bcrypt hash in `court_pins`, counts failures per court and device in `court_pin_attempts` with the escalating lock, and gives a session limited to the court until venue midnight. `set-court-pin` refuses guessable PINs and ends the court's sessions at once (D-C16, D-C34).
- **Razorpay.** `create-order` takes the amount from the database; `verify-payment` checks the HMAC and only reports; `razorpay-webhook` verifies the signature over the raw body, is idempotent on the event id, and is the only place an entry becomes paid; `process-refund` uses the refund id as the idempotency key (state machine 5).
- **Notifications.** `notify` writes transactional messages (receipt, invoice, confirmations, partner link, invites, refund, court PIN) to `outbox`, and a sender delivers them by WhatsApp, SMS or email. Alerts (schedule, score, follows) are in-site and browser push only, never WhatsApp (C-22). `announce` writes alerts and sends push to `push_subscriptions`.

Also read: `docs/state-machines.md` (tournament, match, entry, lineup window, payment, offline rally queue), `docs/diagrams/architecture.md` and `docs/diagrams/data-model.md`.

## Must do before go-live

From `docs/security-review.md`. Each item points to the finding with the detail.

**Logins**
- [ ] 1. Caps on code requests and verifies per destination and per IP, a failure lock per destination, a bot challenge after repeated requests (SEC-01). *Production:* per destination and per device (IP) limits and the destination lock are built (the engine's SEC-01 rules); no bot challenge yet. (Verified: V6, V7.)
- [ ] 2. UUID v4 for code request, entry, payment and media ids; link tokens of 128 bits or more, single use, expiring, stored hashed; links never verify a mobile (SEC-18). *Production:* link tokens are 128-bit random; entry, payment and media ids are still counters.
- [x] 3. The organiser login answers listed and unlisted emails alike (SEC-06). *Production:* the password login answers a listed and an unlisted email alike (401). (Verified: V3.)
- [ ] 4. 1-hour access tokens with refresh rotation and reuse detection, an organiser idle timeout, a fresh code before `changeMobile`, `processRefund`, `addOrganiser` and `removeOrganiser`, "Log out everywhere"; notify the old number on a mobile change (SEC-11, SEC-17). *Production:* organiser and owner sessions slide with an idle and absolute limit; no refresh rotation, fresh-code step or "Log out everywhere" yet.

**Referee court PIN**
- [x] 5. Escalating lockout per court and device or IP, organiser alerts, no effect on live sessions, an organiser "Unlock court" (SEC-02, SEC-03). *Production:* built in the engine; a New PIN unlocks the court. The organiser alert on a lockout was not checked live. (Verified: V13, V25.)
- [x] 6. PINs hashed with bcrypt in pgcrypto; trivial PINs refused; `court_pins` readable by no role; never a PIN in `audit_log` or a kept message body. *Production:* HMAC-SHA256 with a server secret instead of bcrypt; trivial PINs refused; no plain PIN stored or logged. (Verified: V10, V24.)
- [x] 7. A new PIN ends the court's referee sessions at once (D-C16). *Production:* a session ends when the court's PIN is newer than the session. (Verified: V14.)
- [x] 8. The scorer lock bound to the session, not the client's device id; no raw device ids broadcast (SEC-04). *Production:* the scorer lock is bound to the server session. (Verified: V26.)

**Roles and data**
- [x] 9. RLS on every table, matching `apiSpec` access and each method's row rule; the role-matrix suite run against staging (SEC-26). *Production:* the store tables have RLS on with no policies (service role only); every method's access and row rule is enforced by the engine on the server. (Verified: V27.)
- [x] 10. Every input re-validated with the same Zod schemas in Edge Functions and RPCs; every answer parsed with its output schema in the adapter. *Production:* every input and every answer is parsed with the contract's Zod schemas on the server. (Verified: V28.)
- [x] 11. Mobiles and emails only to organisers (and owners for their own squad, if confirmed); never in public views, public channel payloads or push text. *Production:* the engine's views keep mobiles and emails out of public answers and channels. (Verified: V9.)

**Realtime**
- [x] 12. Private channels only; `realtime.messages` RLS gives select by topic and no client insert; events sent server-side (SEC-05). *Production:* events are written server side only; the feed gives each session only the channels it may hear. (Verified: V17, V18.)

**Payments**
- [ ] 13. `create-order` takes the amount from the database, never the request. *Production:* pending with Razorpay.
- [ ] 14. `verify-payment`: HMAC-SHA256 of `order_id|payment_id`, compared in constant time; it only reports. *Production:* pending with Razorpay.
- [ ] 15. `razorpay-webhook`: signature over the raw body; order, amount and currency checked; idempotent on the event id and unique on `gateway_payment_id`; the only place an entry is marked paid. *Production:* pending with Razorpay.
- [ ] 16. Refunds: policy amount and what is left checked on the server; refund id as the Razorpay idempotency key; the webhook sets `processed`. *Production:* pending with Razorpay.
- [ ] 17. Keys in Edge Function secrets only; only the publishable Supabase key and the Razorpay key id reach the browser (SEC-24 adds the three verify fields to `PayInput`). *Production:* secrets stay on the server (Resend and WhatsApp settings in server-only tables); Razorpay pending.

**Uploads, messages and enquiries**
- [ ] 18. Server-side sniff, decode and re-encode (strips EXIF and GPS), 8 MB limit, generated names, `nosniff`, private entry photos behind signed URLs (SEC-13). *Production:* type sniffing and the 8 MB limit are built; no re-encoding or EXIF strip yet.
- [ ] 19. Rate limits on `notify` and `create-enquiry`, and a bot check on enquiries (SEC-14, SEC-15). *Production:* a per-IP limit on every call; no bot check on enquiries yet.

**Offline rally queue**
- [x] 20. Rules replay per event, idempotency unique on `(match_id, client_id)`, the `clientId` prefix bound to the lock's session, no decision on the device's time (SEC-20). *Production:* rules replay per event, idempotent on clientId, sequence gaps refused, decisions on the server clock. (Verified: V15.)

**Privacy (verify with counsel)**
- [ ] 21. Notice and consent text, purpose per field, retention and a deletion job, export and deletion requests, a grievance contact, guardian consent under 18 (SEC-12, DPDP Act 2023). *Production:* the privacy view exists; consent, retention and deletion are pending (counsel).

**Deploy**
- [x] 22. nginx serves the frontend's `security-headers.conf` with the real Supabase URL (SEC-09), and the live build uses `EXPO_PUBLIC_API_ADAPTER=supabase` (SEC-07). *Production:* Vercel serves the export's Content-Security-Policy (script hashes), HSTS and nosniff; the live build uses the live adapter with no mock inside. (Verified: V1.)

**Added with the FLEXON home (after the security review)**
- [ ] 23. `site_businesses` changes only through the two organiser RPCs, each logged as `site_edit`; PLAY stays `active`; `site-media` takes organiser uploads only; and `create-enquiry` refuses a business that is Coming soon. *Production:* home edits are organiser-only and logged; refusing enquiries for a Coming soon business is not built yet.

## Deploy and the Supabase swap (from `README.md`)

**Deploy to the Hostinger VPS with nginx** (README, "Deploy to a Hostinger VPS with nginx"; the export is static files, so the server runs no Node):

1. Build locally or in CI: `npm ci`, then `npm run build:web` with `EXPO_PUBLIC_API_ADAPTER=supabase` and the Supabase URL and publishable key set (CI secrets in Flexon's GitHub account).
2. Upload `dist/` whole (never `dist/*`, which skips `dist/.nginx/`) into a new release folder; replace `YOUR-PROJECT` in `.nginx/security-headers.conf` with the project ref on every release (unless `EXPO_PUBLIC_SUPABASE_URL` was set); point the `current` symlink at it; `nginx -t` and reload. Rollback is the symlink back plus a reload.
3. HTTPS with Let's Encrypt (`certbot certonly --webroot`, then `certbot renew --dry-run`).
4. The server block in the README: `routes.conf` before `location /`, the cache rules, the headers include, the `.ttf` location above the assets location.
5. Test after each deploy with the README's checklist: status codes and headers, hard refresh of dynamic routes, 404s, cache headers, gzip, 405 for POST, no CSP violations, the manifest and service worker, offline reload, the fonts, and on the Supabase build no demo helper and no `__FLEXON_MOCK__`.

**Swap the mock adapter for Supabase** (README, "Swap the mock adapter for Supabase"):

1. Add `@supabase/supabase-js` and one client in `src/api/supabase/` from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`, with its auth session kept through `src/storage`.
2. Replace each `throw new NotImplemented('ns.method')` with the call its comment names: a select or a view under RLS for a read, a security-definer RPC for a transaction, an Edge Function for anything with a secret, a provider call or engine maths.
3. Return `Result<T>`: parse every answer with the method's output schema and map every failure to the closed error set (the README gives the Postgres and HTTP mapping).
4. Re-validate every input with the same Zod schema in the RPC or Edge Function.
5. Run the `src/lib` engines on the server (import map or bundle per function on Deno); never write the rules again.
6. Order: `system.now` and `auth`; public reads with realtime; `scoring` and `organiser`; `entries` and `payments`; then `teams`, `schedule`, `setup`, `media`, `alerts`, `enquiries`, `site` and `audit`.
7. Check each namespace against the role matrix (`roles.test.ts`), pointed at a staging project (SEC-26).
8. After any schema, method or stub-comment change, run `npm run docs:api`; `contract.test.ts` fails while `docs/api-contract.md` is stale.

Environment variables (names only; values in `.env.local`, CI secrets or Edge Function secrets, never in a committed file): the code reads `EXPO_PUBLIC_API_ADAPTER`, `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` today; the README proposes the Razorpay, WhatsApp, SMS, email, referee JWT and VAPID names.

## Third-party accounts

Every account in Flexon Ventures' name, on a shared Flexon email, with the engineer invited as a member (proposal §14, §20). Costs only as the proposal states them in §18. Detail and set-up steps: `docs/third-party-accounts.md`.

| # | Account | For | Cost (proposal §18) |
|---|---|---|---|
| 1 | Domain registrar | The one domain | Registrar price, yearly |
| 2 | Hostinger VPS | nginx serving the static export (L-03) | Not in §18 |
| 3 | GitHub | Code and CI in Flexon's account | Not in §18 |
| 4 | Supabase (plus a staging project) | Database, Auth, Realtime, Storage, Edge Functions | Plan based, monthly |
| 5 | Razorpay (KYC, GSTIN) | Entry and team fees, invoices, refunds | 2% + GST per payment |
| 6 | Email sending | Login codes, receipts, invoices | Email codes: free tier |
| 7 | WhatsApp Business API, Meta business verification | Player and owner codes, transactional messages | About ₹0.12 per code; Meta verification |
| 8 | SMS provider, DLT registration | Player SMS codes (off by default) | ₹0.15 to ₹0.25 per code; DLT registration |
| 9 | YouTube channel with live streaming | One stream per court | Free; venue kit at cost |
| 10 | Google Fonts | Fonts, bundled at build time | No account |
| 11 | Let's Encrypt | HTTPS | Not in §18 (no charge) |
| 12 | Web push keys (VAPID) | Browser notifications | No account |

## Questions for the engineer

Each question gives what the frontend assumes today. Write the answer on the line, then add a row to `docs/decisions.md` where it decides something.

**Architecture**

1. Is Supabase the backend (L-06): Postgres with RLS, Auth, Realtime, Storage and Edge Functions? \
   *Frontend assumes:* yes; the stub and the schema draft are written for it. \
   **Answer (production):** Supabase Postgres holds the data; the handlers run in the Next.js API on Vercel rather than RLS and Edge Functions. Supabase Auth is used only as the email fallback.

2. Which writes become RPCs and which Edge Functions? \
   *Frontend assumes:* reads through PostgREST and views under RLS; transactions as security-definer RPCs that check the role and write `audit_log`; anything with a secret, a provider call or rules maths as an Edge Function, as each stub comment says. \
   **Answer (production):** Every method goes through one API route that runs its handler; the only database function is the atomic commit fx_commit.

3. How do the `src/lib` engines run in Edge Functions on Deno (open question D-11)? \
   *Frontend assumes:* imported through an import map or bundled per function; the rules are never written a second time. \
   **Answer (production):** The src/lib engines run inside the bundled engine (esbuild, Node); never written again.

4. Referee sessions: a custom-signed JWT with a `court` claim, or an anonymous sign-in plus a `referee_sessions` row (D-01)? \
   *Frontend assumes:* either; a new PIN ends the court's sessions at once (D-C16); the session ends at venue midnight. \
   **Answer (production):** A server session key in an httpOnly cookie, tied to the court, ending at venue midnight; a new PIN ends it.

5. How does RLS know the role a person is acting in (D-10)? \
   *Frontend assumes:* `auth.switchRole` sets `users.active_role`, copied into the JWT by a Custom Access Token hook (D-C14). \
   **Answer (production):** The role is part of the server session; auth.switchRole as in the contract.

6. An organiser is added by email before their first login, but `OrganiserAccount.userId` is required (D-07). Create the auth user with the admin API, or make `userId` nullable? \
   *Frontend assumes:* no preference; the contract has `userId` required today. \
   **Answer (production):** Organiser accounts are created in the store (u-org-1, info@flexonventures.in); login by password for now.

7. A public league team entry exists before its `teams` row (D-08), and owner alerts may go to a mobile with no account yet (D-09). How are they stored? \
   *Frontend assumes:* `entries.team_name` holds the entry until `decide_entries` creates the team; owner alerts follow the registered mobile (D-C30). \
   **Answer (production):** As the mock: the entry holds the team until approval; owner access follows the registered mobile.

8. One `settings` table with a `venue` key, or `app_settings` for the clock (D-13)? \
   *Frontend assumes:* one `settings` table. \
   **Answer (production):** One settings record in the store.

**Scale**

9. What load must one match day carry: viewers at once, courts, matches, rallies per minute? \
   *Frontend assumes:* the seed's one venue with 4 courts. No source gives a load figure. \
   **Answer (production):** One venue, four courts. Not load-tested beyond the matchday run.

10. Which Supabase plan fits that load (Realtime connections and messages, database size, Edge Function calls, storage for photos)? \
    *Frontend assumes:* not decided; proposal §18 says "plan based, monthly". \
    **Answer (production):** The current Supabase plan; not sized yet.

**Realtime**

11. Alerts: Postgres changes on `alerts`, or a broadcast on the private `alerts:{userId}` channel (D-05)? \
    *Frontend assumes:* either; both are drafted in the schema. \
    **Answer (production):** The event feed: alerts:{userId} events, heard only by that user.

12. The referee heartbeat: an Edge Function that upserts `referee_presence` and sends `organiser:today` `referee`, since clients may not insert on `realtime.messages` (D-04)? \
    *Frontend assumes:* yes, `scoring.heartbeat` as a function call. \
    **Answer (production):** scoring.heartbeat through the same API.

13. Every channel private, clients listen only, events sent by the database or Edge Functions (SEC-05). Confirm, and say how triggers broadcast score events. \
    *Frontend assumes:* score events patch the cache directly; everything else makes the hooks refetch. \
    **Answer (production):** Yes: events are written by the commit on the server; clients only read the filtered feed.

14. After a reconnect, does the backend replay missed events, or does the client refetch? \
    *Frontend assumes:* the client refetches; `onStatus` maps the socket to `connected`, `reconnecting`, `offline`. \
    **Answer (production):** The client reads everything again after a gap (reconnecting, then connected).

**Offline sync**

15. `submit-score`: replay every event through the engine, idempotent on `(match_id, client_id)`, `sequence_gap` on a gap, at most 200 events a batch. Confirm. \
    *Frontend assumes:* exactly this (state machine 6). \
    **Answer (production):** Yes, as the engine does: replay per event, idempotent on clientId, sequence_gap, at most 200 a batch.

16. When is a scorer lock released (B-08)? \
    *Frontend assumes:* when the scorer is closed, after 60 seconds with no contact from the device, or on an organiser takeover (logged `scorer_takeover`); the lock is bound to the server session (SEC-04). \
    **Answer (production):** As the mock: on close, after 60 seconds with no contact, or an organiser takeover.

17. A correction that changes a knockout winner after the next round was played (B-10): flag the later match, or clear results downstream? \
    *Frontend assumes:* the state machine flags it for the organiser; the draw engine clears downstream (D-E06). One must be picked. \
    **Answer (production):** As the engine: the state machine flags it for the organiser.

18. `system.now`: does the server give its own time, and is it accurate enough for tap stamps (D-C41)? \
    *Frontend assumes:* yes; the queue keeps the offset and never stamps a tap before the last event. \
    **Answer (production):** Yes: system.now is the server clock.

**Payments**

19. How does the browser get the Razorpay key id (D-02)? \
    *Frontend assumes:* `EXPO_PUBLIC_RAZORPAY_KEY_ID` at build time, or returned with the order (a contract change); `PayInput` gains the three Razorpay verify fields (SEC-24). \
    **Answer (production):** Pending with Razorpay.

20. Which webhook events does `razorpay-webhook` handle, and how is a failed or late capture shown? \
    *Frontend assumes:* payment, order and refund events; the mock models `captured`, `failed` and `pending` outcomes. \
    **Answer (production):** Pending with Razorpay.

21. Receipt and GST invoice numbering: format and series per financial year (D-12)? \
    *Frontend assumes:* database sequences; the format is agreed with FLEXON's accountant. \
    **Answer (production):** Pending with Razorpay.

22. A refund that fails at Razorpay: retried by whom, and shown where? \
    *Frontend assumes:* the refund shows as failed to the organiser (the mock's `setNextRefundOutcome('failed')`). \
    **Answer (production):** Pending with Razorpay.

**Notifications**

23. WhatsApp: Meta's Cloud API directly or a business solution provider? Supabase Auth's WhatsApp channel, or the Send SMS hook? \
    *Frontend assumes:* not chosen; templates are needed for the code and for each message kind. \
    **Answer (production):** The Meta Cloud API directly (console settings); switched off until Meta verification.

24. SMS: which DLT-registered provider, and through which hook? \
    *Frontend assumes:* not chosen; SMS stays off until DLT is done (C-21). \
    **Answer (production):** Off (no DLT registration).

25. Email: which provider for Supabase Auth SMTP and the outbox? \
    *Frontend assumes:* not chosen. \
    **Answer (production):** Resend, from no-reply@flexonventures.in; Supabase email as the fallback.

26. How does the outbox sender run (a queue, a scheduled function, a trigger), and how are failures retried? \
    *Frontend assumes:* `notify` inserts into `outbox` and "a worker sends"; nothing more is specified. \
    **Answer (production):** Login codes are sent right after the commit; other transactional messages are logged in the outbox but not sent yet.

27. Web push: who sends it, and is the VAPID public key a build variable (D-03)? \
    *Frontend assumes:* `EXPO_PUBLIC_VAPID_PUBLIC_KEY` at build time. The frontend's push subscription (NEW-011) is not built yet. \
    **Answer (production):** Not built yet.

**Storage**

28. `tournament-media`: public bucket, or private with signed URLs, given draft photos before publishing (D-06)? \
    *Frontend assumes:* public, with unguessable media ids in the paths. \
    **Answer (production):** Photos are kept in the store for now; a bucket is pending.

29. Which image library re-encodes uploads in `media-upload` on Deno? \
    *Frontend assumes:* not chosen; the device already resizes (longest edge 1024 px for entry and squad photos, WebP at 0.85). \
    **Answer (production):** None: the device resize only.

**Hosting**

30. Hostinger VPS with nginx serving the static export (L-03), deployed by GitHub Actions. Confirm, and name the region. \
    *Frontend assumes:* yes; the README has the nginx block and the deploy steps. \
    **Answer (production):** Vercel (Mumbai, bom1), deployed from GitHub; main is production, dev is the preview.

31. Staging, backups and restore: a second Supabase project for staging and daily backups with one tried restore (proposal §14). What does the chosen plan include? \
    *Frontend assumes:* both are needed before go-live. \
    **Answer (production):** Preview deploys share the production database; a staging project and a tried restore are pending.

32. The CSP: run `Content-Security-Policy-Report-Only` first, then enforce? \
    *Frontend assumes:* yes. \
    **Answer (production):** Enforced from the start: the export's policy with its script hashes.

**Costs**

33. What will the stack cost per month at the load of question 9 (Supabase, VPS, WhatsApp, SMS, email)? \
    *Frontend assumes:* only the §18 figures: about ₹0.12 per WhatsApp code, ₹0.15 to ₹0.25 per SMS code, email free tier, 2% + GST per payment. \
    **Answer (production):** Not estimated yet.

**Timelines**

34. How long for each part, in the README's order (auth and reads, scoring, entries and payments, the rest)? \
    *Frontend assumes:* no estimate yet. \
    **Answer (production):** Built and live on 5 Dec 2026, except Razorpay and WhatsApp.

35. When are staging, the matchday test on the live stack (proposal §14) and go-live? \
    *Frontend assumes:* not set. \
    **Answer (production):** Live on 5 Dec 2026; the matchday test ran on the live stack (28 of 28).

36. Which items of the must-do list are in the first release, and which (if any) can wait with a decision row? \
    *Frontend assumes:* all 23 before go-live. \
    **Answer (production):** See the ticks in the must-do list.

**FLEXON home, sessions and what is not built**

37. The `site` namespace: `site_businesses` with the two security-definer RPCs and a trigger broadcast on `site:home`, or another shape? \
    *Frontend assumes:* as `docs/api-contract.md` and the schema draft say; anyone may read and listen, organisers write. \
    **Answer (production):** Store cells for site_businesses; site:home events on the feed; organiser-only writes, logged.

38. Sessions per tab (open question D-15): keep Supabase Auth's one session per browser, or keep the referee's court session per tab? \
    *Frontend assumes:* the mock keeps one session per tab, a mock-only choice so one browser can test every role. \
    **Answer (production):** One session per browser, in an httpOnly cookie.

39. `create-enquiry` refusing a Coming soon business: which error code, and is it a contract change before go-live? \
    *Frontend assumes:* the web app hides Coming soon businesses from the form; nothing refuses them on the server yet. \
    **Answer (production):** Not refused on the server yet.

40. Loop upload (open question D-16): add a `loop` field with a `site_video` media purpose, or keep the loops as web app assets? \
    *Frontend assumes:* web app assets for now; an uploaded picture switches its tile's loop off. \
    **Answer (production):** Loops stay web app assets.

41. Web push for follows (NEW-011) and the install prompt (NEW-012) are not built. Are they in the first release, and who builds the push sender? \
    *Frontend assumes:* not in prototype 1; browser notifications work while the web app is open (SYS-024). \
    **Answer (production):** Not in the first release.

42. Passkeys for organisers and owners (NEW-029) are proposed only and change L-11. Wanted, and when? \
    *Frontend assumes:* not built; logins stay as L-11 until a decision row (A-10). \
    **Answer (production):** Not now.

## Engineer approval checklist

- [ ] Ran `npm ci` and `npm run verify` (VERIFY PASS). *(Verified 5 Dec 2026: `npm ci` and the web export pass; unit tests 1,135 to 1,144 of 1,151 pass in a full run. The failures are 3 suites that need the `reference/` folder (not in the production copy) and time-outs in 2 hooks suites that pass on their own (25 of 25). Lint: 5 errors, 1 of the same missing folder and 4 file-name casing errors that occur only on Windows. Not VERIFY PASS.)*
- [ ] Opened the review links (`#organiser`, `#referee`, `#captain`, `#player`, `#home`) in tabs side by side and saw a change in one reach the others. *(The two review artifacts were read; the side-by-side role test was not run. The same cross-role behaviour was verified on production instead: V8, V12, V17.)*
- [ ] Built with `EXPO_PUBLIC_API_ADAPTER=mock`, served it, and studied every view as every role, including the downloads (CSV export, QR code, printable sheets), which the artifact viewer cannot show. *(The mock export was built; it was not studied view by view.)*
- [x] Studied the mock backend: `src/api/mock/README.md`, `core.ts` (the edge), the handlers, and `mockControls` in the browser console. *(its core.ts edge is the model for server/engine.ts)*
- [ ] Ran the end-to-end suite (`npm run e2e`) at the three sizes.
- [ ] Read `docs/api-contract.md` and the role matrix; ran `src/api/mock/__tests__/roles.test.ts`. *(`src/api/client.ts` was read and `roles.test.ts` runs in the unit suite; `docs/api-contract.md` was regenerated, not read in full.)*
- [ ] Reviewed `docs/supabase-schema.sql` and resolved or answered each `TODO(engineer):`. *(superseded by the store cells)*
- [ ] Reviewed `docs/state-machines.md` and confirmed the backend keeps all six. *(Not reviewed as a document. The backend runs the same handlers that keep them; the match and entry machines were exercised on production.)*
- [x] Confirmed the login code Edge Functions (`request-code`, `verify-code`). *(As engine methods; verified on production: V3 to V7.)*
- [x] Confirmed the court PIN Edge Functions (`referee-login`, `set-court-pin`). *(As engine methods; verified on production: V10 to V14, V24, V25.)*
- [x] Confirmed the scoring Edge Functions (`claim-scorer`, `submit-score`, `confirm-result`). *(As engine methods; verified on production: V15, V16, V26, and the 28-step matchday.)*
- [ ] Confirmed the Razorpay Edge Functions (`create-order`, `verify-payment`, `razorpay-webhook`, `process-refund`). *(pending)*
- [ ] Confirmed the notification path (`notify`, the outbox sender, `announce`, web push). *(login codes only)*
- [ ] Confirmed `media-upload` and the four storage buckets (with `site-media`). *(photos in the store for now)*
- [ ] Reviewed the `site` namespace, `site_businesses` and `site:home`, and the server-side refusal of enquiries for a Coming soon business. *(`site.getHome` works on production; the server-side refusal is not built.)*
- [x] Decided per-tab sessions (question 38) and recorded the decision row. *(Decided: one session per browser, an httpOnly cookie. The decision row is in this document; `docs/decisions.md` is not updated yet.)*
- [ ] Ran the matchday simulation (`e2e/matchday/`) at 390 and 1440 and read `docs/evidence/_matchday/`. *(The Playwright simulation was not run. An API-level matchday ran on the live site instead: 28 of 28 steps.)*
- [ ] Read `docs/accessibility.md`, `docs/performance.md` and `docs/native-readiness.md`, and listed what the backend changes in them.
- [ ] Followed the README's deploy steps on a staging VPS and its after-deploy checklist. *(Not followed: production deploys on Vercel, with no staging project.)*
- [x] Noted what is not built: NEW-011, NEW-012, NEW-029, and the WhatsApp number for ECO-008 (pending from Ishan).
- [ ] Accepted the "Must do before go-live" list, or recorded each exception as a decision row. *(Each item is marked with its production state; acceptance of the open items is FLEXON's decision.)*
- [ ] Checked the third-party account list and who opens each. *(Partly: Vercel, Supabase, Resend, GitHub and the domain are in use; Razorpay, Meta WhatsApp and SMS are not opened.)*
- [x] Answered every question above. *(Each answer states what production does; open ones say pending.)*
- [ ] Built a Supabase bundle (`EXPO_PUBLIC_API_ADAPTER=supabase npm run build:web`) and saw no demo helper. *(Not built: production uses the `live` bundle, which was checked to carry no mock, seed or demo helper.)*

Engineer: ______________________ Signature: ______________________ Date: ____________

---

# Part 3. Founder questionnaire (draft for the engineer to expand)

What FLEXON's founder must approve or supply before launch. Each item gives the default the build uses now. The engineer expands this into the founder demo below, shows each journey, and records the answers. Ids in brackets point to `docs/open-questions.md`.

## Rules and formats

1. **Default formats** (L-10, D-20). *Default:* doubles best of 3 games to 11 with side-out scoring; singles one game to 15 with rally scoring; win by 2; editable per category. \
   **Answer:** ☐ Open. The defaults are live and editable per category.
2. **Flexon rating formula** (A-01). *Default:* each side moves by K × (share of games won − share expected), K = 0.10, spread 1.00, both partners move the same, clamped to 2.00 to 6.00, walkovers change nothing. \
   Answer: ______________________________________________
3. **New players unrated until 5 matches** (D-28, supersedes A-02). *Default:* calculated from the first match, shown as "Not rated yet" until 5; unrated players are unseeded. Confirm. \
   Answer: ______________________________________________
4. **Gender of a new player** when none is given (A-03). *Default:* the mock sets M at first login until the player edits Me; desk entries take it from the category. \
   **Answer:** ☐ Open. Production uses the default.
5. **League tie result and draw** (A-05). *Default:* won on more matches, then games, then points; level on all three is a draw worth 1 table point. \
   Answer: ______________________________________________
6. **Lineup limits** (A-06). *Default:* one doubles or singles match plus the mixed doubles; mixed is one man and one woman; a missing lineup at the start is flagged, never an automatic forfeit. \
   Answer: ______________________________________________
7. **Rules readings where the rulebook is silent** (A-07). *Default:* a second verbal warning counts as a technical warning; retirement at 10–10 gives 12–10; under side-out scoring a golden point is won only on serve; a time-out before the first rally is accepted. \
   Answer: ______________________________________________
8. **Knockout shapes and third place** (A-08). *Default:* 4 groups top 2 give quarter-finals A1 v B2, C1 v D2, B1 v A2, D1 v C2; 2 groups give semi-finals; 1 group's top 2 play a final; no third-place match unless the category asks. \
   Answer: ______________________________________________
9. **Match-day defaults** (B-03 to B-07, B-09). *Default:* entries read as closed at the closing time but the organiser still presses Close entries; lineups show to both teams only when both are locked; a rejected lineup not replaced stands; moving one match of a tie moves the tie; a live match can change court and take a forfeit; an invited partner cannot decline (the 48-hour hold runs out). \
   Answer: ______________________________________________
10. **Rules not modelled** (C-01 to C-11): challenges, best of 5, fault reasons, paddle checks, line judges, double elimination, carried penalties. *Default:* none built. Which, if any, are needed? \
    Answer: ______________________________________________

## Money and refunds

11. **Entry and team fees** for the first real tournaments. *Default:* the seed's demo fees only (for example ₹1,400 in the Diwali Doubles Bash). \
    **Answer:** ☐ Open. Free entries and desk payments work now; online fees wait for Razorpay.
12. **Refund policies offered** (`until_close`, `organiser_decides`, `none`) and the default for new tournaments. \
    *Default:* the organiser picks one per tournament in the form builder.
    Answer: ______________________________________________
13. **Gateway fee and refunds after closing** (A-04). *Default:* the fee estimate is 2% plus 18% GST on the fee, each rounded half a paisa up; under "until entries close" nothing is refunded by rule after the closing time. \
    Answer: ______________________________________________
14. **Waitlist payment and places** (B-01, B-02). *Default:* no payment on joining the waitlist, a promoted entry pays then; a place is held once the fee is captured. \
    Answer: ______________________________________________
15. **GSTIN and invoice numbering** (A-11, D-12). *Default:* the invoice prints "To be added"; numbering agreed with FLEXON's accountant. \
    GSTIN: ______________________ Numbering: ______________________
16. **Razorpay account** in Flexon Ventures' name with KYC, settlement bank account, test then live mode. \
    **Answer:** ☐ Open: Razorpay account, KYC and keys still to come.

## Messaging channels and costs

17. **Login code channels.** *Default:* email and WhatsApp on, SMS off until DLT registration (C-21). Costs from proposal §18: about ₹0.12 per WhatsApp code, ₹0.15 to ₹0.25 per SMS code, email codes on a free tier. \
    **Answer:** ☑ Decided (5 Dec 2026): email codes on (Resend); WhatsApp off until Meta verification; SMS off.
18. **Transactional messages by WhatsApp** (receipt, invoice, entry confirmation, partner link, owner and player invites, refund, court PIN; C-22). *Default:* yes; alerts stay in-site and browser only. §18 gives no price for these messages. \
    **Answer:** ☐ Open: waits for WhatsApp.
19. **Meta business verification and DLT registration**: who at FLEXON does them, and by when? \
    **Answer:** ☐ Open: Meta business verification in progress; DLT not started.

## Branding and photos

20. **Photos for the Builds, Events and Venues views.** *Default:* the home tiles use the generated pictures (questions 39 to 44); the views' own photo section shows the placeholder "Photo from Flexon's projects" on the demo backend only. \
    Answer: ______________________________________________
21. **Tournament cover and gallery photos** for the first tournaments. *Default:* court art when no cover is set. \
    Answer: ______________________________________________
22. **Photo sizes** (A-09). *Default:* entry and squad photos longest edge 1024 px, WebP at 0.85; covers 1600 px; gallery 2048 px. \
    Answer: ______________________________________________
23. **Icon and name.** *Default:* the web app is named FLEXON, with a ball-yellow pickleball icon drawn by `scripts/generate-pwa-icons.mjs`. \
    **Answer:** ☑ Decided: the name FLEXON with the official FLEXON Ventures logo (the F with the pickleball) on icons, previews and emails.

## Contact details

24. **FLEXON's WhatsApp and phone number** for the call and WhatsApp buttons beside the enquiry form (A-13, questions-log 24). *Default:* hidden (`contactMobile: null`). **Pending from Ishan.** \
    **Number:** ☐ Open: still pending.
25. **Who reads enquiries** (A-12). *Default:* listed for organisers in Setup with a "new" flag; no email is sent to FLEXON when one arrives. \
    Answer: ______________________________________________
26. **Organiser emails** on the allow-list (audit question 34). *Default:* the demo organiser `ops@flexonventures.in` only. \
    **Emails:** ☑ Decided: info@flexonventures.in (password login for now).

## Legal and privacy

27. **Privacy notice (DPDP Act 2023)** (SEC-12). *Default:* a one-line notice at log in, entry and enquiry, and a draft `/privacy` view marked for legal review, with retention "to be confirmed by Flexon" and a contact placeholder. **Needs counsel.** \
    Answer: ______________________________________________
28. **Consent, retention and deletion**: consent ticks, how long each kind of data is kept, how a person asks for export or deletion, the grievance contact, guardian consent for players under 18. \
    Answer: ______________________________________________
29. **Terms, rules acceptance and refund policy text** shown at entry step 5. \
    Answer: ______________________________________________
30. **Who sees mobiles.** *Default:* organisers, and team owners for their own squad (SEC-26 notes this differs from the brief, which says organisers only). \
    Answer: ______________________________________________

## Launch plan

31. **Domain** for the web app. \
    **Answer:** ☑ Decided: flexonventures.in, served at www.flexonventures.in (live since 5 Dec 2026).
32. **First tournament**: name, dates, venue, courts, categories, format. \
    Answer: ______________________________________________
33. **Courts, referees and streams**: the number of courts, a referee per court, a YouTube live stream per court (the venue kit is FLEXON's). \
    Answer: ______________________________________________
34. **Matchday test on the live stack** before the first event (proposal §14): date and who takes part. \
    **Answer:** ☑ Done on the live stack on 5 Dec 2026 (scripted, 28 of 28); a matchday with people is still to schedule.
35. **Screen sizes** (A-14). *Default:* 390, 768 and 1440 px checked; the proposal says four sizes. \
    Answer: ______________________________________________
36. **Later items**: passkeys (A-10), Hindi or Bengali text (questions-log 10), iOS and Android builds (L-02). \
    Answer: ______________________________________________

## Builds, Events and Venues content

37. **Copy for each information view** (A-12). *Default:* the build's own copy in `src/copy/eco.ts`. \
    Answer: ______________________________________________
38. **Services listed per pillar**, and whether an enquiry should go to a different person per pillar. \
    Answer: ______________________________________________

## The FLEXON home

The new home (D-31, D-33) opens on the four businesses, with the night match broadcast intro, the picture loops and the live ticker. It raises these.

39. **Which businesses are live, and when.** *Default:* FLEXON PLAY Open now; BUILDS, EVENTS and VENUES Taking enquiries (the seed). An organiser can set any of the three to Coming soon, which shows Coming soon, opens nothing and takes no enquiries. Which are open at launch, which are Coming soon, and on what dates does each change? \
    Answer: ______________________________________________
40. **Who may edit the home content.** *Default:* every organiser on the allow-list, at `/organiser/setup/home` (name, one line, status, picture, order), each change logged as `site_edit`; PLAY is always first and always Open now. Should editing be limited to named people, or need a second person's approval? \
    **Answer:** ☑ Decided for now: the organiser on the allow-list (info@flexonventures.in).
41. **Rights to the generated photos and videos.** *Default:* the four day stills, the night stills and the four loops were made with HeyGen at Ishan's request (24 credits for all pictures and loops; sources in `docs/design/directions/home-v3/photos/SOURCES.md`, `docs/design/directions/home-v4/loops/SOURCES.md` and `assets/video/home/SOURCES.md`). HeyGen's terms for commercial use are not yet checked. No real people or places are named subjects, but the PLAY picture has a building resembling the Victoria Memorial in the background. Keep them for launch after a terms check, or replace them with FLEXON's own photos and footage (with consent from anyone shown)? \
    Answer: ______________________________________________
42. **Launch copy for the home.** *Default:* the business names (FLEXON PLAY, BUILDS, EVENTS, VENUES); the lines from the seed, with PLAY's "Tournaments, player profiles, registrations, live scores and rankings."; the status words Open now, Taking enquiries and Coming soon; the button labels Enter PLAY and Enquire; the intro's wordmark with the THE SPORTS ECOSYSTEM strip; the ticker's facts, all from live data. Approve or rewrite each. \
    Answer: ______________________________________________
43. **Motion on the home.** *Default:* as Ishan approved (D-33): the intro about 2 seconds, once per visit, skippable, none under reduced motion; the 5-second picture loops, the live ticker with Pause and a slight floodlight flicker on the settled screen; no live pulse on PLAY. Confirm. \
    Answer: ______________________________________________
44. **Loops for new pictures.** *Default:* a loop belongs to its shipped picture; when an organiser uploads a new picture, that tile shows the still with no loop. Should organisers be able to upload a loop too (open question D-16), and who makes the loops? \
    Answer: ______________________________________________

## New requirements from production (5 Dec 2026)

45. **Meta WhatsApp.** Finish Meta business verification and supply the permanent system-user access token; then WhatsApp codes and messages are switched on. \
    Answer: ☐ Open
46. **Razorpay.** An account in Flexon Ventures' name with KYC, the GSTIN, the settlement account, and the test and live keys. \
    Answer: ☐ Open
47. **Email on the domain.** Add Google Workspace MX records to `flexonventures.in`, so `info@flexonventures.in` receives mail (sending from `no-reply@` already works). \
    Answer: ☐ Open
48. **Rotate the shared secrets.** The Supabase keys and database password and the Resend API key were shared in a chat; replace them. \
    Answer: ☐ Open
49. **Organiser password.** Replace the temporary organiser password, and name any further organisers. \
    Answer: ☐ Open
50. **The first real tournament.** Name, dates, courts, categories, fees and format, to publish from the organiser view (question 32). \
    Answer: ☐ Open
51. **Hidden organiser address.** Whether the organiser view should sit behind a secret path (ADMIN_SECRET_PATH in Vercel). \
    Answer: ☐ Open
52. **Staging.** A second Supabase project for staging and a tried restore (question 31 of part 2). \
    Answer: ☐ Open

## Founder demo (outline for the engineer to build)

Run it on the review links (one tab per role, each with its own sign-in) or on the mock build, with three browser windows side by side (visitor, organiser, referee) and a phone for the referee if possible. Show downloads (CSV, QR, printable sheets) on the mock build, not in the artifact viewer. After each journey, ask the questions listed and write the answers above.

1. **The front door.** The FLEXON home: the intro, the four businesses, the loops and the live ticker; an enquiry from Venues; then, as organiser, set VENUES to Coming soon and watch the open home, `/venues` and the enquiry form change with no reload. Ask 20, 24, 25, 37 to 44.
2. **A visitor on match day.** Play home, On court now, a live match centre with the stream, the rules guide, a player profile. Ask 1, 3, 23.
3. **A player enters.** Diwali Doubles Bash: category, details, code, partner, pay by UPI, ticket, receipt and invoice; the partner confirms from the link; withdraw and see the refund. Ask 11 to 16, 27 to 29.
4. **The organiser creates a tournament.** The wizard with photos, categories, format and the form builder; publish; the registration link. Ask 8, 10, 12, 21, 32.
5. **The organiser runs the entries.** Review and approve, the waitlist, pairing partner requests, the draw, the schedule. Ask 9, 14.
6. **Match day.** Today's court board; call a match; the referee logs in with the PIN, runs the pre-match check and scores; offline and back online; a time-out and a penalty; slide to confirm; standings and bracket update; the organiser corrects a result. Ask 5 to 7, 33, 34.
7. **A league tie.** The owner logs in, the window opens, picks and submits the lineup, the tie starts and both lineups show, the table updates, the team fee is paid. Ask 5, 6.
8. **Money and setup.** Entries money tiles, a refund, Setup: courts and PINs, streams, login codes and their cost, payments. Ask 13, 15 to 19, 26.
9. **Close.** What is open (part 1), the launch plan, and the legal items. Ask 30, 31, 35, 36.

---

# Appendix A. Feature index

Every feature of `docs/feature_list.json` with its status as defined in the status key. "Evidence" is the folder under `docs/evidence/`.

<!-- appendix:features:start -->

Totals: Verified 243, Built 1, Open 3 (247 features). Statuses are the `status` field of `docs/feature_list.json`. Titles are the feature list's; where a title is the prototype's (ECO-001 splash, ECO-003 role logins), the acceptance steps were rewritten to what is built (D-31, D-33).

| Id | Feature | Status | Evidence |
|---|---|---|---|
| SYS-001 | Project scaffold: Expo Router, TypeScript strict, NativeWind… | Verified | unit and build checks |
| SYS-002 | Design tokens and fonts: colours light and dark, type scale, spacing… | Verified | unit and build checks |
| SYS-003 | Theme: follow the device, with a remembered toggle in Me and Setup | Verified | unit and build checks |
| SYS-004 | Shell and responsive layout: top bar, bottom tab bar, side rail and… | Verified | unit and build checks |
| SYS-005 | Base components: buttons, segments, tabs, chips, tags, rows, facts… | Verified | unit and build checks |
| SYS-006 | Bottom sheet and toast | Verified | unit and build checks |
| SYS-007 | Code input: six-digit code and four-digit PIN boxes | Verified | unit and build checks |
| SYS-008 | Court art, scorer half court, ball and the 26 icons as SVG components | Verified | unit and build checks |
| SYS-009 | Contract: Zod schemas for every entity in src/contract | Verified | unit and build checks |
| SYS-010 | Typed API client interface with an adapter switch | Verified | unit and build checks |
| SYS-011 | Mock adapter: in-memory store seeded with the Kolkata dataset on a… | Verified | unit and build checks |
| SYS-012 | Realtime subscribe() with a live-score ticker in the mock | Verified | unit and build checks |
| SYS-013 | Supabase adapter stub with every method signed and documented | Verified | unit and build checks |
| SYS-014 | Storage interface: IndexedDB on web, AsyncStorage on native | Verified | unit and build checks |
| SYS-015 | Scoring engine: pure replay of a rally log, score call string, golden tests | Verified | unit and build checks |
| SYS-016 | Standings calculator: points per win, head to head, game difference… | Verified | unit and build checks |
| SYS-017 | Draw generator: snake seeding into 1, 2 or 4 groups | Verified | unit and build checks |
| SYS-018 | Knockout builder: group winners meet runners-up from another group… | Verified | unit and build checks |
| SYS-019 | Schedule generator: first match, match length and courts, without… | Verified | unit and build checks |
| SYS-020 | Lineup window maths: opens 30 minutes before the tie, closes at the… | Verified | unit and build checks |
| SYS-021 | Sessions, roles and route guards | Verified | unit and build checks |
| SYS-022 | Message outbox notify(): receipts and invoices, entry confirmations… | Verified | unit and build checks |
| SYS-023 | Alerts engine: alerts for followers on moves, court changes, published… | Verified | unit and build checks |
| SYS-024 | Browser notifications for alerts, with a permission prompt | Verified | SYS-024 |
| SYS-025 | Installable web app: manifest, icons and a service worker added after… | Verified | unit and build checks |
| SYS-026 | Static export, nginx notes and the /admin redirect | Verified | unit and build checks |
| SYS-027 | Audit log: every score change, undo, timeout, move, walkover… | Verified | unit and build checks |
| SYS-028 | Razorpay checkout flow (mock): UPI, card, net banking; success, failure… | Verified | unit and build checks |
| SYS-029 | Flexon rating calculated from results | Verified | unit and build checks |
| SYS-030 | Loading, empty, error and not-found states; copy check for 'web app' and… | Verified | unit and build checks |
| SYS-031 | Accessibility and reduced motion | Verified | unit and build checks |
| SYS-032 | Entries engine: places taken and left, entry state, waitlist order and… | Verified | unit and build checks |
| SYS-033 | Money engine: totals for a scope, gateway fee, GST invoice lines, refund… | Verified | unit and build checks |
| SYS-034 | Lineup eligibility engine: players per tie match, who may play which… | Verified | unit and build checks |
| SYS-036 | Mock persistence and cross-tab sync: snapshots through the storage… | Verified | unit and build checks |
| SYS-038 | Route guards: each role view sends a missing or wrong session to its own… | Verified | unit and build checks |
| SYS-039 | Payments in the mock: orders, capture reported by the webhook… | Verified | unit and build checks |
| SYS-040 | Offline score queue: every tap saved to storage first with clientId and… | Verified | unit and build checks |
| ECO-001 | Splash: FLEXON branding with a bouncing ball, 1.5 seconds, tap to skip | Verified | ECO-001 |
| ECO-002 | Four pillars: FLEXON PLAY, BUILDS, EVENTS, VENUES with accents, one line… | Verified | ECO-002 |
| ECO-003 | Home links to the role logins and to live scores | Verified | ECO-003 |
| ECO-004 | FLEXON BUILDS information view with enquiry form | Verified | ECO-004 |
| ECO-005 | FLEXON EVENTS information view with enquiry form | Verified | ECO-005 |
| ECO-006 | FLEXON VENUES information view with enquiry form | Verified | ECO-006 |
| ECO-007 | Enquiry form component: name, mobile, email, message, pillar… | Verified | ECO-007 |
| PLAY-001 | Home: live-event banner with links to live matches and the tournament view | Verified | PLAY-001 |
| PLAY-002 | Home: 'On court now' rail of live and next match cards that update live | Verified | PLAY-002 |
| PLAY-003 | Home: Tournaments rail with dates and a places-left bar | Verified | PLAY-003 |
| PLAY-004 | Home: Champions and Top players rails | Verified | PLAY-004 |
| PLAY-005 | Play navigation: tabs Home, Matches (live count), Events, Players, Log… | Verified | PLAY-005 |
| PLAY-006 | Sports: Pickleball live, five sports 'Coming soon' | Verified | PLAY-006 |
| PLAY-007 | Pickleball: Tournaments, or Practice mode 'Coming soon' | Verified | PLAY-007 |
| PLAY-008 | Format picker: Singles, Doubles, League with tournament counts; 'See all… | Verified | PLAY-008 |
| PLAY-009 | Tournament listing: format chips, Upcoming, Live, Past; tiles; empty state | Verified | PLAY-009 |
| PLAY-010 | Tournament header and Overview: banner, Enter button with fee and… | Verified | PLAY-010 |
| PLAY-011 | Tournament Schedule tab: matches by day with court and time; message… | Verified | PLAY-011 |
| PLAY-012 | Tournament Standings tab: group table per category with qualifiers in… | Verified | PLAY-012 |
| PLAY-013 | Tournament Bracket tab: rounds with live, result and time boxes; swipe… | Verified | PLAY-013 |
| PLAY-014 | Tournament Rules tab: scoring, standings, walkover and paddle rules of… | Verified | PLAY-014 |
| PLAY-015 | Follow tournament sheet: whole tournament or chosen categories, Save… | Verified | PLAY-015 |
| PLAY-016 | Matches: Live (count), Upcoming, Results | Verified | PLAY-016 |
| PLAY-017 | Match centre scoreboard: names, game chips, serve ball, points, serving… | Verified | PLAY-017 |
| PLAY-018 | Match centre Live tab: momentum strip of the last 24 rallies and the… | Verified | PLAY-018 |
| PLAY-019 | Match centre Scorecard tab: game table, match stats, format, referee | Verified | PLAY-019 |
| PLAY-020 | Match centre Watch tab: the court's YouTube live stream with the score… | Verified | PLAY-020 |
| PLAY-021 | Follow a match; upcoming-match state | Verified | PLAY-021 |
| PLAY-022 | Players: list sorted by win rate with search by name or area | Verified | PLAY-022 |
| PLAY-023 | Player profile: stats, Flexon rating, 'On court now' banner | Verified | PLAY-023 |
| PLAY-024 | Player profile: last five results and tournaments played with the round… | Verified | PLAY-024 |
| PLAY-025 | Alerts: list newest first, unread marker, mark read on open, links to… | Verified | PLAY-025 |
| PLAY-026 | Enter step 1, Category: fee and places taken for each | Verified | PLAY-026 |
| PLAY-027 | Enter step 2, Your details: the fields and own questions the organiser… | Verified | PLAY-027 |
| PLAY-028 | Enter step 3, Verify mobile: six-digit code that creates the player's… | Verified | PLAY-028 |
| PLAY-029 | Enter step 4, Partner: invite by name and mobile with a 48-hour hold, or… | Verified | PLAY-029 |
| PLAY-030 | Enter step 4 for leagues, Team: team name and squad size; the entrant… | Verified | PLAY-030 |
| PLAY-031 | Enter step 5, Pay: summary, accept rules and refund policy, pay with… | Verified | PLAY-031 |
| PLAY-032 | Entry confirmed: ticket with entry number, category, dates, player and… | Verified | PLAY-032 |
| PLAY-033 | Full category: join the waitlist, see position, get promoted | Verified | PLAY-033 |
| PLAY-034 | Partner confirmation from a link: verify mobile and confirm the pairing | Verified | PLAY-034 |
| PLAY-035 | Log in role picker: Player, Team owner, Organiser or referee | Verified | PLAY-035 |
| PLAY-036 | Player log in: mobile with a code by WhatsApp or SMS, or email… | Verified | PLAY-036 |
| PLAY-037 | Me: name, verified mobile, link to my player profile, Log out | Verified | PLAY-037 |
| PLAY-038 | Me: my entries with status, entry number, receipt and invoice | Verified | PLAY-038 |
| PLAY-039 | Me: following (matches, tournaments, categories) with unfollow | Verified | PLAY-039 |
| PLAY-040 | Me: withdraw an entry and see the refund under the tournament's refund… | Verified | PLAY-040 |
| ORG-001 | Organiser login: Organiser or Referee switch, work email and six-digit… | Verified | ORG-001 |
| ORG-002 | Organiser navigation: top bar with the organiser's name; tabs Today… | Verified | ORG-002 |
| ORG-003 | Today: day summary tiles (Played, On court, Next start, Schedule) | Verified | ORG-003 |
| ORG-004 | Today: court cards (live score or next match, referee, stream, Score or… | Verified | ORG-004 |
| ORG-005 | Match control: scoreboard, status steps (Scheduled, Live scoring open… | Verified | ORG-005 |
| ORG-006 | Start match and score: marks it live for viewers and opens scoring for… | Verified | ORG-006 |
| ORG-007 | Move match sheet: new time and court, clash check, lineup window… | Verified | ORG-007 |
| ORG-008 | Award walkover sheet: pick the side that gets the match | Verified | ORG-008 |
| ORG-009 | Correct the result of a completed match, with a reason, logged | Verified | ORG-009 |
| ORG-010 | Match history: score changes, moves, walkovers and corrections for this… | Verified | ORG-010 |
| ORG-011 | Tournaments: Live, Upcoming, Past; tiles that show the next step; New | Verified | ORG-011 |
| ORG-012 | New tournament wizard shell: six steps, step bar, Back and Continue… | Verified | ORG-012 |
| ORG-013 | Wizard steps 1 and 2: Type (Singles, Doubles, League) and Details (name… | Verified | ORG-013 |
| ORG-014 | Wizard step 3: categories with entry limit and fee; Add a category sheet | Verified | ORG-014 |
| ORG-015 | Wizard step 3 for leagues: number of teams, fee per team, squad minimum… | Verified | ORG-015 |
| ORG-016 | Wizard step 4: stage, groups, qualifiers, side-out or rally, games to… | Verified | ORG-016 |
| ORG-017 | Form builder: each field Required, Optional or Not asked; name, mobile… | Verified | ORG-017 |
| ORG-018 | Form builder: your own questions as a short answer or a pick from a list | Verified | ORG-018 |
| ORG-019 | Form builder: entry controls (open and close dates, automatic or manual… | Verified | ORG-019 |
| ORG-020 | Entry form preview sheet: exactly what a player will see | Verified | ORG-020 |
| ORG-021 | Wizard step 6: review with Edit links, then Publish | Verified | ORG-021 |
| ORG-022 | Tournament view header and tabs: Overview, Registration, Players or… | Verified | ORG-022 |
| ORG-023 | Overview: six-step progress where only the next step has a button; Close… | Verified | ORG-023 |
| ORG-024 | Overview: set-up summary, editable after publishing | Verified | ORG-024 |
| ORG-025 | Overview: publish results, mark the tournament completed and record… | Verified | ORG-025 |
| ORG-026 | Registration tab: open or closed tag, entries against places, dates… | Verified | ORG-026 |
| ORG-027 | Registration tab: change the form after publishing and save | Verified | ORG-027 |
| ORG-028 | Players tab: entries by category with seed and status | Verified | ORG-028 |
| ORG-029 | Players tab: Add an entry for a desk sign-up, marked paid at the desk | Verified | ORG-029 |
| ORG-030 | Players tab: Edit entry (change partner, move to waitlist, withdraw with… | Verified | ORG-030 |
| ORG-031 | Players tab: pair up players who asked for a partner, before the draw | Verified | ORG-031 |
| ORG-032 | Players tab: waitlist and promotion when a place frees | Verified | ORG-032 |
| ORG-033 | Teams tab: league teams with owner, mobile and an access switch | Verified | ORG-033 |
| ORG-034 | Teams tab: Add a team | Verified | ORG-034 |
| ORG-035 | Teams tab: Assign owner by name and mobile, with a WhatsApp invite | Verified | ORG-035 |
| ORG-036 | Teams tab: edit any team, its squad and its players | Verified | ORG-036 |
| ORG-037 | Draw tab: choose groups and qualifiers, Generate draw, Generate again | Verified | ORG-037 |
| ORG-038 | Draw tab: Edit matchups by tapping two entries to swap them | Verified | ORG-038 |
| ORG-039 | Draw tab: Confirm draw and the confirmed view | Verified | ORG-039 |
| ORG-040 | Draw tab: knockout bracket generated from the groups, editable by hand | Verified | ORG-040 |
| ORG-041 | Schedule tab: build from first match time, match length and courts | Verified | ORG-041 |
| ORG-042 | Schedule tab: move any slot before publishing, with clash warnings | Verified | ORG-042 |
| ORG-043 | Schedule tab: Publish schedule, then the published list with Move, Live… | Verified | ORG-043 |
| ORG-044 | League: generate ties and their matches, record tie results, league… | Verified | ORG-044 |
| ORG-045 | Entries: money tiles (Collected, Razorpay fees, Refunded) and places… | Verified | ORG-045 |
| ORG-046 | Entries: To review and Confirmed lists; approve or reject entries and teams | Verified | ORG-046 |
| ORG-047 | Entries: review owners' lineups | Verified | ORG-047 |
| ORG-048 | Entries: Refunds list with one-tap refund through Razorpay | Verified | ORG-048 |
| ORG-049 | Setup menu: Courts and referees, Live streams, Login codes, Payments… | Verified | ORG-049 |
| ORG-050 | Courts and referees: a referee per court and New PIN | Verified | ORG-050 |
| ORG-051 | Live streams: a YouTube live link for each court | Verified | ORG-051 |
| ORG-052 | Login codes: Email, WhatsApp and SMS options with their cost | Verified | ORG-052 |
| ORG-053 | Payments: Razorpay account, fee, invoices and refunds summary | Verified | ORG-053 |
| ORG-054 | League playoffs: semi-final and final ties made from the top four of the… | Verified | ORG-054 |
| ORG-055 | Lineup missing at the start of a tie: flagged to the organiser, who… | Verified | ORG-055 |
| ORG-056 | Setup: enquiries from FLEXON BUILDS, EVENTS and VENUES listed for the… | Verified | ORG-056 |
| ORG-HOME | Setup: the organiser edits the FLEXON home's four businesses (name, one… | Verified | ORG-HOME |
| ORG-057 | Overview: reopen entries before a draw is confirmed | Verified | ORG-057 |
| REF-001 | Referee login: pick the court, enter its 4-digit PIN | Verified | REF-001 |
| REF-002 | Locked and empty states: upcoming match not started, nothing scheduled… | Verified | REF-002 |
| REF-003 | Scorer layout: court and category bar, big score call, two half-court… | Verified | REF-003 |
| REF-004 | Tap the side that won the rally: serve, server number and score call… | Verified | REF-004 |
| REF-005 | Undo the last rally | Verified | REF-005 |
| REF-006 | Timeout: logged, with a 60-second countdown | Verified | REF-006 |
| REF-007 | No signal: the badge turns to Offline and each rally is saved on the… | Verified | REF-007 |
| REF-008 | Back online: saved rallies send in order and the screen shows Synced | Verified | REF-008 |
| REF-009 | Confirm result: locks the match and updates standings and bracket | Verified | REF-009 |
| REF-010 | After confirming: the referee stays on their court and sees the next match | Verified | REF-010 |
| REF-011 | Organiser opens the scorer from Today or match control and returns there… | Verified | REF-011 |
| REF-012 | Resume after a reload and stop two devices scoring one match | Verified | REF-012 |
| OWN-001 | Owner login: registered mobile and a WhatsApp code; links to the… | Verified | OWN-001 |
| OWN-002 | Owner navigation: top bar 'Team owner' with the owner's name; tabs Next… | Verified | OWN-002 |
| OWN-003 | Next tie card: both crests, time and court, and the notice when the… | Verified | OWN-003 |
| OWN-004 | Countdown ring and window states: before it opens, open with time left… | Verified | OWN-004 |
| OWN-005 | Your lineup summary with the submitted time, hidden from the other team… | Verified | OWN-005 |
| OWN-006 | After the start: both lineups shown and the tie's matches link to the… | Verified | OWN-006 |
| OWN-007 | Pick lineup: two players for each tie match from the squad, with a counter | Verified | OWN-007 |
| OWN-008 | Eligibility: a player can play one doubles match plus the mixed doubles | Verified | OWN-008 |
| OWN-009 | Submit lineup, change it until the start, locked at the start | Verified | OWN-009 |
| OWN-010 | Squad: player cards with photo and category, 'In lineup' tags and the… | Verified | OWN-010 |
| OWN-011 | Edit player sheet: photo, name, plays in Men's or Women's, Remove, Save | Verified | OWN-011 |
| OWN-012 | Add player: photo, full name, mobile, plays in; the player is invited on… | Verified | OWN-012 |
| OWN-013 | Fixtures: the season's ties as cards to swipe | Verified | OWN-013 |
| OWN-014 | League table: P, W, L, Pts with the playoff places marked | Verified | OWN-014 |
| OWN-015 | Team fee payment with the Razorpay flow | Verified | OWN-015 |
| OWN-016 | Receipts and GST invoice for the team fee | Verified | OWN-016 |
| OWN-017 | Own team only: access paused by the organiser, mobile not registered | Verified | OWN-017 |
| MD-001 | Matchday: the organiser starts a match, the referee scores it, the… | Verified | MD-001 |
| MD-002 | Matchday: the organiser moves a match and a league tie, and players… | Verified | MD-002 |
| MD-003 | Matchday: a tournament is published, a player enters and pays, the… | Verified | MD-003 |
| MD-004 | Matchday: a league tie from the lineup window to the league table, with… | Verified | MD-004 |
| MD-005 | Matchday: a referee loses signal mid-match, keeps scoring, reconnects… | Verified | MD-005 |
| MD-006 | Matchday: a tournament runs through all six steps, from published to… | Verified | MD-006 |
| HRD-001 | Role enforcement sweep: every guarded route and every API method refuses… | Verified | unit tests (`roles.test.ts`, `security.test.ts`) |
| HRD-002 | Performance budget: first load, live updates and long lists stay fast on… | Verified | `docs/performance.md` |
| HRD-003 | Native readiness: every browser-only capability sits behind a platform… | Verified | `docs/native-readiness.md` |
| NEW-001 | Play navigation with four destinations (Home, Matches, Tournaments… | Verified | NEW-001 |
| NEW-002 | One log-in entry that asks for a mobile number or email first and routes… | Verified | NEW-002 |
| NEW-003 | Court QR for referees: a printable code for each court that opens that… | Verified | NEW-003 |
| NEW-004 | Court QR for spectators: a link for each court that opens the match… | Verified | NEW-004 |
| NEW-005 | Home ticker of real facts: live courts, matches played, entries open… | Verified | NEW-005 |
| NEW-006 | Tournament action bar that stays in reach: fee, places left, closing… | Verified | NEW-006 |
| NEW-007 | One category picker shared by Schedule, Standings and Bracket… | Verified | NEW-007 |
| NEW-008 | Tournament view opens on the tab that fits its state: Overview when… | Verified | NEW-008 |
| NEW-009 | Partners wanted: players who asked for a partner are listed by category… | Verified | NEW-009 |
| NEW-010 | Matches grouped by tournament and court, with the matches you follow… | Verified | NEW-010 |
| NEW-011 | Web push for follows: match called, game and result, schedule move… | Open (not built) | none |
| NEW-012 | Install prompt, unread count on the icon, and an installed web app that… | Open (not built) | none |
| NEW-013 | Court board: every court at once with its state (free, called, warming… | Verified | NEW-013 |
| NEW-014 | "Up next" queue beside the court board with one action to start a match… | Verified | NEW-014 |
| NEW-015 | "Needs you" list: walkover available, referee offline, court idle, entry… | Verified | NEW-015 |
| NEW-016 | Activity log drawer on wide screens: every start, move, walkover and… | Verified | NEW-016 |
| NEW-017 | Command palette on wide screens: jump to a match, court, tournament or… | Verified | NEW-017 |
| NEW-018 | Batch actions on Entries: select several rows to approve, refund or message | Verified | NEW-018 |
| NEW-019 | Court board for a venue screen: a read-only, full-screen board of… | Verified | NEW-019 |
| NEW-020 | Login code as one input with autofill: one-time-code autocomplete… | Verified | NEW-020 |
| NEW-021 | Screen wake lock on the scorer: the screen stays on for the whole match… | Verified | NEW-021 |
| NEW-022 | Slide to confirm the result, with a keyboard and screen-reader equivalent | Verified | NEW-022 |
| NEW-023 | Pre-match check before the first rally: court, category, both sides… | Verified | NEW-023 |
| NEW-024 | Undo names the rally it will remove | Verified | NEW-024 |
| NEW-025 | UPI in the checkout: hand-off to an installed UPI payment choice on… | Verified | NEW-025 |
| NEW-026 | Share card: a result or an "I'm in" card made on the device and sent… | Verified | NEW-026 |
| NEW-027 | Match summary engine: runs of points, game lines and turning points… | Verified | NEW-027 |
| NEW-028 | Match centre: rule-based summary lines in the feed and a momentum strip… | Verified | NEW-028 |
| NEW-029 | Passkeys as an optional faster way back in for organisers and team… | Open (proposed, A-10) | none |
| PLAY-041 | Pickleball rules guide: court and equipment, how a rally works, scoring… | Verified | PLAY-041 |
| ORG-060 | Wizard step 2 Photos: cover photo with 16:9 crop and up to 12 gallery… | Verified | ORG-060 |
| ORG-061 | Registration is open page after Publish: public registration link and… | Verified | ORG-061 |
| ORG-062 | Tournament photos after publishing: edit the cover and gallery, add… | Verified | ORG-062 |
| SYS-060 | Media API: image upload with client-side resize, type and size checks… | Verified | unit and build checks |
| SYS-061 | Alerts for entries opening and closing on followed tournaments (the bell… | Verified | unit and build checks |
| SYS-062 | Scoring engine for the D-23 rules: end changes, toss and starting… | Verified | unit and build checks |
| SYS-063 | Draw and schedule engines: third place (none, a match or a consolation… | Verified | unit and build checks |
| PLAY-042 | Match centre shows rule events: who serves and receives, ends changed… | Verified | PLAY-042 |
| PLAY-043 | Enter step 2: photo upload, emergency contact and club or academy when… | Verified | PLAY-043 |
| PLAY-044 | Entering a singles category: four steps, no partner step | Verified | PLAY-044 |
| PLAY-045 | Me: edit my details (name, area, photo) and change my mobile number with… | Verified | PLAY-045 |
| ORG-063 | Draw tab for a knockout-only category: seeded bracket with byes, swap… | Verified | ORG-063 |
| ORG-064 | Players directory for the organiser: find any player, edit their… | Verified | ORG-064 |
| ORG-065 | Entries: approve or reject a league team entry; on approval the entrant… | Verified | ORG-065 |
| ORG-066 | Call a match to court, and late-arrival forfeits counted from the call… | Verified | ORG-066 |
| ORG-067 | Withdraw an entry from a category in play: its remaining matches are… | Verified | ORG-067 |
| ORG-068 | Wizard step 4 additions (D-23): win by 2 or golden point, time-outs per… | Verified | ORG-068 |
| ORG-069 | Tournament history and Setup history: the organiser's audit trail with… | Verified | ORG-069 |
| REF-013 | Pre-match toss, choice, starting ends and starting server of each team… | Verified | REF-013 |
| REF-014 | Change ends: a step at the end-change point and between games, a… | Verified | REF-014 |
| REF-015 | Time-outs by kind and allowance: standard (2, or 3 for games to 21)… | Verified | REF-015 |
| REF-016 | Conduct penalties: verbal warning, technical warning, technical foul… | Verified | REF-016 |
| REF-017 | Retire a side, or a player whose partner plays on; the outcome is… | Verified | REF-017 |
| REF-018 | Undo to an earlier rally: pick how far back, with every rally it removes… | Verified | REF-018 |
| ECO-008 | FLEXON home enquiry band below the four businesses, with WhatsApp and… | Verified | ECO-008 |
| HRD-004 | Every view checked at four sizes before launch (proposal: every screen… | Built (three sizes; fourth waits, A-14) | the feature specs (three sizes) |
| ORG-070 | Match-day check-in: mark players present at the desk; the court board… | Verified | ORG-070 |
| ORG-071 | Seeding: set the seed order of a category (Flexon rating by default… | Verified | ORG-071 |
| ORG-072 | Duplicate a past tournament as a new draft: categories, format, form and… | Verified | ORG-072 |
| ORG-073 | Export a tournament's entries, form answers and payments as a CSV file | Verified | ORG-073 |
| ORG-074 | Announcement to a tournament's entrants and followers, sent as an… | Verified | ORG-074 |
| ORG-075 | Suspend and resume a live match (rain, light, safety) with the score… | Verified | ORG-075 |
| ORG-076 | Postpone or cancel a tournament: new dates or a cancellation, alerts to… | Verified | ORG-076 |
| ORG-077 | Category eligibility: gender, Flexon rating ceiling and age group… | Verified | ORG-077 |
| ORG-078 | Printable sheets for the venue: draw, schedule by court, and a match… | Verified | ORG-078 |
| PLAY-046 | Partner hold countdown on My entries, and resend the partner link… | Verified | PLAY-046 |

<!-- appendix:features:end -->

# Appendix B. Decision ids

All in `docs/decisions.md` (L: locked by Ishan; C: contradictions between sources, resolved; D: decided during the build, with D-E for engine and D-C for contract decisions). Questions asked to Ishan and their answers are in `docs/questions-log.md` (35 rows).

<!-- appendix:decisions:start -->

- **Locked by Ishan (L)**, 16: L-01, L-02, L-03, L-04, L-05, L-06, L-07, L-08, L-09, L-10, L-11, L-12, L-13, L-14, L-15, L-16
- **Contradictions resolved (C)**, 39: C-01, C-02, C-03, C-04, C-05, C-06, C-07, C-08, C-09, C-10, C-11, C-12, C-13, C-14, C-15, C-16, C-17, C-18, C-19, C-20, C-21, C-22, C-23, C-24, C-25, C-26, C-27, C-28, C-29, C-30, C-31, C-32, C-33, C-34, C-35, C-36, C-37, C-38, C-39
- **Build decisions (D)**, 34: D-01, D-02, D-03, D-04, D-05, D-06, D-07, D-08, D-09, D-10, D-11, D-12, D-13, D-14, D-15, D-16, D-17, D-18, D-19, D-20, D-21, D-22, D-23, D-24, D-25, D-26, D-27, D-28, D-29, D-30, D-31, D-32, D-33, D-34
- **Engine decisions (D-E)**, 26: D-E01, D-E02, D-E03, D-E04, D-E05, D-E06, D-E07, D-E08, D-E09, D-E10, D-E11, D-E12, D-E13, D-E14, D-E15, D-E16, D-E17, D-E18, D-E19, D-E20, D-E21, D-E22, D-E23, D-E24, D-E25, D-E26
- **Contract and mock decisions (D-C)**, 42: D-C1, D-C2, D-C3, D-C4, D-C5, D-C6, D-C7, D-C8, D-C9, D-C10, D-C11, D-C12, D-C13, D-C14, D-C15, D-C16, D-C17, D-C18, D-C19, D-C20, D-C21, D-C22, D-C23, D-C24, D-C25, D-C26, D-C27, D-C28, D-C29, D-C30, D-C31, D-C32, D-C33, D-C34, D-C35, D-C36, D-C37, D-C38, D-C39, D-C40, D-C41, D-C42

Key build decisions for the engineer: D-04 (rolling matchday clock), D-09 (TanStack Query over the client), D-13 (demo code helper), D-17 (approved design), D-18 (waitlist), D-20 to D-23 (official rules), D-25 (photos and registration link), D-26 (ten extras), D-27 (review build), D-28 (unrated until 5 matches), D-29 (this document), D-30 (a review link per role), D-31 to D-33 (the FLEXON home: four businesses first, organiser-edited businesses, night match broadcast), D-34 (final critique fixes); D-C13 to D-C15 (the mock's edge, tabs and hooks), D-C33 to D-C42 (security fixes and the last API gaps).

<!-- appendix:decisions:end -->
