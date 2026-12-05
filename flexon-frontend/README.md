# FLEXON frontend

FLEXON is a sports ecosystem web app on one domain. It is built with Expo, Expo Router, TypeScript (strict) and NativeWind, ships as a static export served by nginx, and installs as a web app (manifest and service worker). The same codebase becomes the iOS and Android builds later (L-02). Every decision and its reason is in `docs/decisions.md`.

Every view reads and writes through one typed client (`src/api/client.ts`). It has two adapters: **mock**, an in-memory backend with the Kolkata demo data and a live-score ticker, and **supabase**, a stub in which every method is signed and documented but not yet written. Swapping the adapter changes no view (L-05). This README is the backend engineer's handover. With it come `docs/supabase-schema.sql` (a draft schema), `docs/third-party-accounts.md`, `docs/open-questions.md` and the diagrams in `docs/diagrams/`.

This folder is self-contained: copy it anywhere and it runs.

## Views and roles

| View | Path | Who | What |
|---|---|---|---|
| FLEXON home | `/` | anyone | The four pillars: FLEXON PLAY, BUILDS, EVENTS, VENUES |
| FLEXON PLAY (Sports Hub) | `/play/...` | anyone; players log in | Live matches, tournaments, the match centre with the YouTube stream, players, the rules guide, entering and paying, alerts, Me |
| Organiser | `/organiser/...` (`/admin` redirects here, C-03) | organisers (work email code, on an allow-list) | Today's court board, match control, tournaments (wizard with photos), entries and money, players, teams, draw, schedule, league, setup |
| Referee | `/ref`, `/ref/court/[n]` | referees (court + 4-digit PIN) | The scorer for the live match on their own court only, with an offline rally queue |
| Team owner | `/owner/...` | team owners (WhatsApp code to the registered mobile) | Next tie with the lineup window, lineup, squad, fixtures and table, team fee payments and receipts |
| Information | `/builds`, `/events`, `/venues` | anyone | One view per pillar, each with an enquiry form |

Roles (proposal §12, L-11): the **organiser** can do everything, and only organisers correct results (every correction is logged). A **referee** scores the live match on their own court only. A **team owner** manages only their own team, and their lineup is hidden from the other team until the tie starts. A **player** manages only their own entries. The mock enforces these rules exactly as row-level security must (`src/api/mock/__tests__/roles.test.ts`, and the role matrix in `docs/api-contract.md`).

Pickleball is live. Padel, badminton, tennis, table tennis, squash and practice mode show "Coming soon" (L-09). The rules follow the official USA Pickleball 2026 rulebook, adopted by the IPA (D-20 to D-23).

## Requirements

- **Node 22** (`.nvmrc`; `package.json` accepts 20.19 or later) and npm.
- **bash** for `npm run verify`. On Windows, use Git Bash, or run its four steps in PowerShell (see [Verify](#verify)).
- **Playwright 1.63.0** is pinned for the end-to-end tests. It needs its own Chromium. On a new machine, install it once with `npx playwright install chromium`. Agents working inside this folder never run that command (CLAUDE.md).

## Install and run

```bash
npm ci               # exact versions from package-lock.json
npm run web          # dev server with fast refresh (Expo prints the address, usually http://localhost:8081)
```

The dev server uses the mock adapter unless `EXPO_PUBLIC_API_ADAPTER` says otherwise. Demo logins are listed in `src/api/mock/README.md`, for example organiser `ops@flexonventures.in` and player `+91 98300 12345`. On the mock, a labelled demo helper fills in the code or PIN. That helper never exists on the Supabase adapter (questions-log 9, D-13).

### Choosing the adapter

`EXPO_PUBLIC_API_ADAPTER` is read when the bundle is built (`src/api/index.ts`). For `npm run build:web` it is **required**: `mock` for demos and tests, `supabase` for production (docs/security-review.md SEC-07). A misspelt value stops the first load. The web app never falls back to the mock in silence.

```bash
EXPO_PUBLIC_API_ADAPTER=mock npm run build:web
```

```powershell
$env:EXPO_PUBLIC_API_ADAPTER = "mock"; npm run build:web
```

## Verify

```bash
npm run verify       # typecheck -> lint -> unit tests -> web export; prints VERIFY PASS or VERIFY FAIL
```

It must be green before anything is called done. On Windows without bash, run the same four steps in PowerShell:

```powershell
npm run typecheck; if ($?) { npm run lint }; if ($?) { npm test }; if ($?) { $env:EXPO_PUBLIC_API_ADAPTER = "mock"; npm run build:web }
```

## Build and preview the static export

```bash
npm run build:web    # expo export -p web into dist/, then scripts/postexport-pwa.mjs
npm run serve        # serves dist/ on http://127.0.0.1:4321 (PORT, HOST) with the production URL rules
```

`scripts/postexport-pwa.mjs` turns the export into an installable web app. It copies the icons to `dist/icons/`, writes `dist/manifest.webmanifest` and adds the manifest and theme-colour tags to every page. It writes `dist/sw.js`, the service worker, whose cache version is a hash of every precached file. It also writes the nginx include files into `dist/.nginx/`: `routes.conf`, the rules for the dynamic routes, and `security-headers.conf`, the CSP, HSTS and other headers (SEC-09).

`npm run serve` (`scripts/serve-dist.mjs`) answers URLs in the same order nginx must:

1. the exact file (`/manifest.webmanifest`)
2. the path plus `.html` (`/play/tournaments` gives `/play/tournaments.html`)
3. the path plus `/index.html` (`/play` gives `/play/index.html`)
4. a dynamic shell (`/play/t/anything` gives `/play/t/[id].html`)
5. `/+not-found.html` with status 404

Paths under `/_expo/`, `/assets/` and `/icons/` are files or nothing: they are never answered with an HTML page. Dot-folders such as `/.nginx/` are never served.

Builds made side by side by several agents use separate folders and ports:

```bash
DIST_DIR=dist-a PORT=4400 npm run build:web && DIST_DIR=dist-a PORT=4400 npm run serve
```

```powershell
$env:DIST_DIR = "dist-a"; $env:PORT = "4400"; npm run build:web; npm run serve
Remove-Item Env:DIST_DIR, Env:PORT     # back to dist/ and 4321
```

## Test

```bash
npm test                                   # Jest: engines, contract, mock backend, hooks, storage
npm test -- src/lib/scoring                # one folder or file
npm run build:web && npm run e2e           # Playwright against dist/, at 390x844, 768x1024 and 1440x900
npm run e2e -- e2e/features/ORG-007.spec.ts --project=phone-390
```

`npm run e2e` starts `scripts/serve-dist.mjs` itself (`playwright.config.ts`) and reads `DIST_DIR` and `PORT`, so a build in another folder is tested like this:

```bash
DIST_DIR=dist-a PORT=4400 npm run e2e
```

```powershell
$env:DIST_DIR = "dist-a"; $env:PORT = "4400"; npm run e2e
```

Specs are named after features (`e2e/features/<feature-id>.spec.ts`; the features are in `docs/feature_list.json`). Screenshots are under `docs/evidence/<feature-id>/`. Scratch specs go in `e2e/tmp/`, which the suite and git ignore. The end-to-end tests drive the mock through `globalThis.__FLEXON_MOCK__` (clock, ticker, network, payments; see `src/api/mock/README.md`), so they run against a mock build only.

## Component library: `/_catalogue`

Every component of the kit (`src/ui/`) is shown in every state at `/_catalogue`: `http://localhost:8081/_catalogue` in development, or `http://127.0.0.1:4321/_catalogue` from `npm run serve`. Light and dark both follow the theme switch. The export includes `_catalogue.html`, so it is also reachable on the live domain unless nginx blocks it (see the server block).

## Project layout

```
app/            Expo Router routes: thin files that render a screen from src/features
src/features/   screens, one folder per view (home, play, organiser, ref, owner, eco, builds, events, venues)
src/ui/         the component kit (every component in /_catalogue)
src/theme/      tokens.ts (every visual value), ThemeProvider, useTheme
src/copy/       every string, so the web app can be translated later
src/contract/   Zod schemas: the single source of truth for data shapes (rules.ts holds the engine types)
src/api/        client.ts (apiSpec, ApiClient), index.ts (adapter choice), hooks/, mock/, supabase/ (stub), media/
src/lib/        pure engines: scoring, standings, draw, schedule, window (lineup window), entries, money, rating, format
src/storage/    key-value storage: IndexedDB on the web, AsyncStorage on native, memory in tests
e2e/            Playwright specs (features/, fixtures/, smoke.spec.ts)
scripts/        build-web.mjs, postexport-pwa.mjs, serve-dist.mjs, verify.sh, gen-api-contract.mjs, check-feature-list.mjs
docs/           decisions, audit, state machines, API contract, security review, schema, accounts, open questions, diagrams
reference/      the proposal, walkthrough, prototype, rulebooks and screenshots (read only)
```

Start with `docs/diagrams/architecture.md`. Then read `docs/api-contract.md` (every method and channel), `docs/state-machines.md` (tournament, match, entry, lineup window, payment, offline rally queue) and `docs/security-review.md`.

## Deploy to a Hostinger VPS with nginx

The export is static files, so the server runs no Node. These steps assume Ubuntu or Debian on the VPS with a sudo user. `flexon.example` stands for Flexon's domain.

### 1. Build, locally or in CI

```bash
npm ci
EXPO_PUBLIC_API_ADAPTER=supabase npm run verify     # or build:web once verify is green
```

```powershell
npm ci
$env:EXPO_PUBLIC_API_ADAPTER = "supabase"; npm run build:web
```

The Supabase project URL and publishable key go in at build time (see [Environment variables](#environment-variables)). In CI, keep them as repository secrets in Flexon's GitHub account. A minimal GitHub Actions job runs `actions/setup-node` with `node-version-file: .nvmrc`, then `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build:web` with the three `EXPO_PUBLIC_` variables set, then uploads `dist/` as an artifact or copies it to the VPS over SSH with a deploy key.

### 2. Upload `dist/` whole

Upload the folder itself, never `dist/*`. A shell glob skips the dot-folder `dist/.nginx/`. Upload tools often skip anything called `node_modules`, but the fonts live in `dist/assets/node_modules/@expo-google-fonts/`. Without them the web app falls back to system fonts. Use one folder per release and switch a symlink, so a deploy is atomic and a rollback is one command.

```bash
# from the build machine (bash, macOS, Linux or Git Bash)
STAMP=$(date +%Y%m%d-%H%M)
rsync -a --delete dist/ deploy@flexon.example:/var/www/flexon/releases/$STAMP/
```

```powershell
# Windows PowerShell (OpenSSH scp ships with Windows 10 and 11)
$stamp = Get-Date -Format "yyyyMMdd-HHmm"
scp -r .\dist "deploy@flexon.example:/var/www/flexon/releases/$stamp"
```

Then on the VPS:

```bash
cd /var/www/flexon/releases/$STAMP
find . -type f | wc -l                                   # same count as on the build machine
ls assets/node_modules/@expo-google-fonts                # big-shoulders-display, instrument-sans
ls .nginx                                                # routes.conf, security-headers.conf
# Put the Supabase project URL into the headers file: replace YOUR-PROJECT in the placeholder
# https://YOUR-PROJECT.supabase.co (CSP connect-src, img-src and the wss:// socket) with the project ref.
# A build made with EXPO_PUBLIC_SUPABASE_URL set already has it, and the file's header comment says so.
sed -i 's/YOUR-PROJECT/abcdefghijklmnop/g' .nginx/security-headers.conf   # your project ref
ln -sfn /var/www/flexon/releases/$STAMP /var/www/flexon/current
sudo nginx -t && sudo systemctl reload nginx
```

The placeholder must be edited on every release, because the file is generated by each build. Put the `sed` line in the deploy script. Rollback: point `current` at the previous release folder, then run `nginx -t` and reload. Reloading is needed because nginx reads the two include files only when it loads its configuration.

### 3. HTTPS with Let's Encrypt

```bash
sudo apt install nginx certbot python3-certbot-nginx
sudo mkdir -p /var/www/certbot
# Point the domain's A (and AAAA) records at the VPS first, then:
sudo certbot certonly --webroot -w /var/www/certbot -d flexon.example -d www.flexon.example
sudo certbot renew --dry-run          # certbot's timer renews from then on
```

On the very first run there is no certificate yet, so start with only the port 80 server below. Run certbot, then add the 443 server. `certbot --nginx` can also edit the configuration for you, but the block below is already complete.

### 4. The server block

Save this as `/etc/nginx/sites-available/flexon`, link it into `sites-enabled`, and run `nginx -t`. It sets **no security headers of its own**: they come from `dist/.nginx/security-headers.conf`. nginx drops every inherited `add_header` in a `location` that sets one of its own. That is why no `location` here uses `add_header`, and why `Cache-Control` is chosen by a `map` and sent from the server level.

```nginx
# Cache rules, the same as scripts/serve-dist.mjs: hashed build output and fonts are kept
# for a year; HTML, sw.js and manifest.webmanifest are revalidated on every load.
map $uri $flexon_cache_control {
    default            "no-cache";
    ~^/_expo/static/   "public, max-age=31536000, immutable";
    ~^/assets/         "public, max-age=31536000, immutable";
}
# serve-dist.mjs sends this on sw.js only; an empty value sends no header.
map $uri $flexon_sw_allowed {
    default  "";
    /sw.js   "/";
}

server {
    listen 80;
    listen [::]:80;
    server_name flexon.example www.flexon.example;

    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 301 https://flexon.example$request_uri; }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;                      # nginx 1.25.1 or later; older: "listen 443 ssl http2;"
    server_name www.flexon.example;
    ssl_certificate     /etc/letsencrypt/live/flexon.example/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/flexon.example/privkey.pem;
    return 301 https://flexon.example$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name flexon.example;

    ssl_certificate     /etc/letsencrypt/live/flexon.example/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/flexon.example/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;      # written by certbot's nginx plugin
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    root /var/www/flexon/current;
    index index.html;
    charset utf-8;
    server_tokens off;

    # Security headers (CSP allowing the YouTube embed and Razorpay Checkout, HSTS, framing,
    # referrer, permissions, nosniff), generated by scripts/postexport-pwa.mjs (SEC-09).
    # Edit its Supabase project URL placeholder on every release (step 2).
    include /var/www/flexon/current/.nginx/security-headers.conf;

    add_header Cache-Control $flexon_cache_control always;
    add_header Service-Worker-Allowed $flexon_sw_allowed;

    # The web app only reads files: GET and HEAD, as serve-dist.mjs.
    if ($request_method !~ ^(GET|HEAD)$) { return 405; }

    # Compression. text/html is always compressed once gzip is on.
    gzip on;
    gzip_vary on;
    gzip_comp_level 6;
    gzip_min_length 1024;
    gzip_types text/css text/javascript application/javascript application/json
               application/manifest+json image/svg+xml font/ttf application/x-font-ttf text/plain;
    # Brotli, only if the module is installed (Debian and Ubuntu: libnginx-mod-http-brotli-filter
    # and libnginx-mod-http-brotli-static, where the release packages them). Then uncomment:
    # brotli on;
    # brotli_comp_level 5;
    # brotli_types text/css text/javascript application/javascript application/json
    #              application/manifest+json image/svg+xml font/ttf text/plain;

    # Never serve dot-folders (dist/.nginx holds the include files).
    location ~ /\. { deny all; return 404; }

    # Optional: hide the component library on the live domain.
    # location = /_catalogue { return 404; }

    # Dynamic route shells (/play/t/<id> -> /play/t/[id].html ...), generated on every build.
    include /var/www/flexon/current/.nginx/routes.conf;

    # Fonts: nginx's stock mime.types has no entry for .ttf. This must come before the
    # assets location, because nginx uses the first regex location that matches.
    location ~ \.ttf$ {
        types { }
        default_type font/ttf;
        try_files $uri =404;
        error_page 404 = @plain404;
    }
    # Build output, fonts and icons are files or nothing (static-routes.mjs ASSET_PREFIXES).
    location ~ ^/(_expo|assets|icons)/ {
        try_files $uri =404;
        error_page 404 = @plain404;
    }
    location = /manifest.webmanifest {
        default_type application/manifest+json;
        try_files $uri =404;
    }

    # Pages: the exact file, path.html, path/index.html; then the shells above; then 404.
    location / {
        try_files $uri $uri.html $uri/index.html =404;
    }

    error_page 404 /+not-found.html;
    location @plain404 {
        types { }
        default_type text/plain;
        return 404 "Not found";
    }
}
```

Notes:

- `routes.conf` holds regex locations. nginx tries regex locations in file order before falling back to `location /`, so the include must come before `location /`, as it does here.
- The `.ttf` location must stay above the assets location. Otherwise fonts are sent as `application/octet-stream`, and gzip skips them.
- This block was checked with `nginx -t` on nginx 1.24 and served the real `dist/` over HTTPS with a self-signed certificate. It used a stand-in `security-headers.conf`, because the real one was not generated yet. These checks from the list below passed: routes and shells, the not-found page and the plain asset 404, the dot-folder 404, cache headers, content types (fonts too), gzip, 405 for POST, and the redirect to HTTPS. The browser checks (CSP, install, offline) and certbot were not run. On nginx older than 1.25.1, use `listen 443 ssl http2;` instead of `http2 on;`.
- If `security-headers.conf` turns out to include its own `Cache-Control`, remove the `add_header Cache-Control` line above so the two do not clash.
- The service worker precaches every page. After a deploy, open tabs keep the old build until the web app asks the new worker to take over (`sw-template.js`: `SKIP_WAITING`). Nothing changes under a referee in the middle of a match.

### 5. Test after each deploy

- [ ] `curl -I https://flexon.example/` gives 200 with `Cache-Control: no-cache` and the security headers (CSP, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`).
- [ ] `http://flexon.example/x` and `https://www.flexon.example/x` redirect to `https://flexon.example/x`.
- [ ] `/play`, `/play/`, `/play/tournaments` and `/organiser` give 200 on a hard refresh.
- [ ] A dynamic route with an id that was not pre-rendered (`/play/t/new-id`, `/play/match/new-id`, `/ref/court/9`) gives 200 and its shell, not the not-found page.
- [ ] `/nothing-here` gives 404 with the FLEXON not-found page. `/_expo/static/js/web/missing.js` gives a plain 404.
- [ ] `/.nginx/routes.conf` gives 404.
- [ ] `curl -I` on a file under `/_expo/static/` and on a font under `/assets/node_modules/@expo-google-fonts/` gives `max-age=31536000, immutable` and the right type (`text/javascript`, `font/ttf`). `/sw.js` and `/manifest.webmanifest` give `no-cache`.
- [ ] `curl -H "Accept-Encoding: gzip" -I` on the main JS bundle shows `Content-Encoding: gzip`, or `br` with Brotli.
- [ ] `curl -X POST https://flexon.example/` gives 405.
- [ ] In Chrome DevTools: no CSP violations in the console on the home view, a match centre with a stream (the YouTube embed plays) and the entry checkout (Razorpay opens). The Application tab shows the manifest with its icons and the service worker active. Lighthouse marks the web app installable.
- [ ] Offline (DevTools, Network, Offline): reloading a view that was opened before still shows it.
- [ ] The fonts are Big Shoulders Display and Instrument Sans, not a fallback (DevTools, Computed, Rendered fonts).
- [ ] The build is the one meant: with `supabase`, no "demo" helper on the login views, and `globalThis.__FLEXON_MOCK__` is undefined in the console.
- [ ] `sudo certbot renew --dry-run` passes.

### Before go-live

The frontend is ready. The backend is not, until every item under **"Must do before go-live (backend engineer)"** in `docs/security-review.md` is done and checked: login and PIN limits, RLS on every table, private realtime channels, Razorpay signature checks and the webhook as the source of truth, upload checks, rate limits, privacy notices, and the deploy items. Two of those are deploy items:

- [ ] The live build was made with `EXPO_PUBLIC_API_ADAPTER=supabase`, set explicitly (SEC-07).
- [ ] nginx serves `security-headers.conf` with the real Supabase project URL (SEC-09). Run it as `Content-Security-Policy-Report-Only` first if the file offers that, then enforce it.

Also before go-live:

- [ ] Every item in the must-do list of `docs/security-review.md` is ticked, with the role-matrix suite run against staging.
- [ ] The accounts in `docs/third-party-accounts.md` are open in Flexon's name, with KYC, Meta verification and DLT registration complete.
- [ ] The open questions marked "before launch" in `docs/open-questions.md` are answered.
- [ ] Daily backups are on (proposal §14), and one restore has been tried.
- [ ] A matchday test has been run on the live stack (proposal §14).

## Swap the mock adapter for Supabase

The plan is in the stub. `src/api/supabase/**` has every method of `ApiClient` with a comment naming the tables, RPC or Edge Function it uses, the access rule and the realtime channel that carries its changes. `docs/api-contract.md` prints them all. `docs/supabase-schema.sql` is a draft schema derived from the Zod schemas: tables, keys, checks, indexes, append-only `match_events` and `audit_log`, storage buckets and RLS policy drafts. Anything uncertain in it is marked `TODO(engineer):`. Open points are gathered in `docs/open-questions.md`.

### Environment variables

Names only. Values go in `.env.local` for local builds (git ignores `.env` and `.env*.local`), in CI secrets, or in Supabase Edge Function secrets. Never put a value in a committed file.

| Name | Where | Read by | Status |
|---|---|---|---|
| `EXPO_PUBLIC_API_ADAPTER` | build | `src/api/index.ts` | in code; `mock` or `supabase` |
| `EXPO_PUBLIC_SUPABASE_URL` | build | the Supabase adapter | named in `src/api/supabase/index.ts` |
| `EXPO_PUBLIC_SUPABASE_KEY` | build | the Supabase adapter | named in `src/api/supabase/index.ts`; the publishable (anon) key only |
| `EXPO_PUBLIC_RAZORPAY_KEY_ID` | build | Razorpay Checkout | proposed; the key id is public. Alternatively return it from `payments.createOrder` (a contract change) |
| `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | build | `pushManager.subscribe` before `alerts.setPush` | proposed |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions | every function | provided by Supabase inside Edge Functions |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Edge Functions | `create-order`, `verify-payment`, `process-refund` | proposed |
| `RAZORPAY_WEBHOOK_SECRET` | Edge Functions | `razorpay-webhook` | proposed |
| `WHATSAPP_API_TOKEN`, `WHATSAPP_SENDER_ID` | Edge Functions | `request-code`, the outbox sender | proposed; exact names depend on the provider |
| `SMS_API_KEY`, `SMS_SENDER_ID`, `SMS_DLT_ENTITY_ID` | Edge Functions | `request-code`, the outbox sender | proposed; template ids per message |
| `EMAIL_API_KEY`, `EMAIL_FROM` | Edge Functions | receipts, invoices and invites from the outbox | proposed; Supabase Auth email codes use the SMTP settings of the Auth dashboard |
| `REFEREE_JWT_SECRET` | Edge Functions | `referee-login` | proposed; only if referee sessions are custom-signed JWTs (see the schema's `referee_sessions`) |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Edge Functions | `announce` and other push senders | proposed |

Today the code reads only the first three. The rest are proposed names for the engineer to adopt or rename. `docs/third-party-accounts.md` says which account each value comes from.

```bash
supabase secrets set --env-file ./supabase/.env.secrets   # Supabase CLI; the file stays out of git
```

### Implementing the stub, method by method

1. Add `@supabase/supabase-js` and create one client in `src/api/supabase/` from the two `EXPO_PUBLIC_` values. Store its auth session through `src/storage` (IndexedDB on the web, AsyncStorage on native), so a reload keeps the login (SEC-19 has the token rules).
2. Replace each `throw new NotImplemented('ns.method')` with the call its comment names. A plain read becomes `from(table).select(...)` or a view under RLS. A transaction becomes an RPC (`rpc('publish_schedule', ...)`, security definer, which checks the role and writes `audit_log`). Anything with a secret, a provider call or engine maths becomes an Edge Function (`functions.invoke('submit-score', ...)`).
3. Return `Result<T>`. Parse every answer with the method's output schema from `apiSpec`, as the mock's edge does (`src/api/mock/core.ts`), and map every failure to one code of the closed set in `src/contract/errors.ts`. No method throws for a failure it can name. Suggested mapping: Postgres `23505` unique violation → `conflict` or `duplicate_entry`, `23514` check violation → `validation`, an RPC's `raise exception 'invalid_state'` (SQLSTATE `P0001`, with the params as JSON in `detail`) → that code, HTTP 401 → `unauthenticated`, 403 or an RLS-empty write → `forbidden`, no row → `not_found`, 429 → `rate_limited`, fetch failure → `network`, anything else → `internal`.
4. Re-validate every input with the same Zod schema inside the RPC or Edge Function. The client's check is for the user only (security review, must do 10).
5. Run the engines on the server. Scoring, standings, draw, schedule, lineup window, money and rating live in `src/lib` and are pure TypeScript (no I/O, time passed in). Edge Functions run on Deno: import them through an import map or bundle them per function, and never write the rules again.
6. Order that unblocks views soonest: `system.now` and `auth`; then the public reads (`tournaments`, `matches`, `players`, `draw`, `teams.getTable`) with realtime; then `scoring` and `organiser`; then `entries` and `payments`; then `teams`, `schedule`, `setup`, `media`, `alerts`, `enquiries` and `audit`.
7. Check each namespace against the role matrix. `src/api/mock/__tests__/roles.test.ts` calls every method as every role. Point the same expectations at a staging project (SEC-26).

`auth.demoCodeHint` is a mock-only method (`mockOnlySpec`). The Supabase adapter never has it, so the demo helper disappears by itself.

### Auth

| Who | Login (L-11) | How on Supabase |
|---|---|---|
| Player | 6-digit code by WhatsApp or SMS to the mobile, or by email; only the channels the organiser left on (C-21) | Edge Function `request-code` checks the channel setting, the rate limits and `code_requests` (CODE_POLICY in `src/contract/auth.ts`: 6 digits, 5 minutes, 5 attempts, 3 resends, 30 seconds apart). It then starts Supabase Auth OTP: `signInWithOtp({ phone, options: { channel: 'whatsapp' or 'sms' } })` or `signInWithOtp({ email })`. `verify-code` calls `verifyOtp`, creates the `users` and `players` rows on a first login (with the name from `VerifyCodeInput.name`) and returns the session. The SMS or WhatsApp provider is set in the Auth dashboard, or through Auth's Send SMS hook for a provider it does not list (needed for an Indian DLT-registered sender). |
| Team owner | WhatsApp code to the mobile the organiser registered for the team, with access on | The same functions, which check `teams.owner_mobile` and `is_access_on` first (`not_registered`, `access_paused`). On the first login the account takes the owner's registered name (D-C30). |
| Organiser | Email code to a work email on the allow-list | The same functions, which check `organisers.email` first. Send email codes through Flexon's own SMTP in the Auth settings. Answer listed and unlisted emails alike (SEC-06). |
| Referee | Court number + 4-digit PIN, for the venue day | Edge Function `referee-login` compares the PIN with the bcrypt hash in `court_pins` (pgcrypto), counts failures in `court_pin_attempts` (5 wrong PINs lock the court for 5 minutes), and gives a session limited to that court. Either it signs a JWT with a `court` claim, or it uses an anonymous sign-in plus a `referee_sessions` row (the schema's TODO). A new PIN (`setup.setPin`, Edge Function `set-court-pin`) ends the court's sessions at once (D-C16). |

`auth.switchRole` changes `users.active_role`. A Custom Access Token hook can copy it into the JWT, so RLS sees the role the person is acting in (D-C14).

### Realtime channels

Views listen with `api.realtime.subscribe(channel, handler, onError)`. The hooks patch scores and unread counts into the query cache and refetch for everything else (`src/api/hooks/README.md`). Every payload is checked against `channelEventSchemas` before a handler sees it. Per SEC-05, **every channel is private** (`supabase.channel(name, { config: { private: true } })`), clients may only listen, and events are sent server-side.

| Channel | Events (`src/contract/realtime.ts`) | Sent by | Who may listen (`realtime.messages` select policy) |
|---|---|---|---|
| `match:{matchId}` | `score`, `status`, `result`, `moved`, `scorer`, `suspension` | `submit-score`, `confirm-result`, `move-match`, `award-forfeit`, `correct-result`, the `suspend_match` and `resume_match` RPCs, triggers on `matches` | anyone |
| `court:{n}` | the match events plus `assignment` | the same, plus a trigger on `matches` (status, court, `called_at`) | anyone |
| `tournament:{tournamentId}` | `updated`, `places`, `draw`, `schedule`, `standings`, `match` | triggers on `entries`, `draws`, `matches`; the RPCs that publish | anyone |
| `alerts:{userId}` | `alert`, `read` | inserts into `alerts` (Postgres changes or a trigger broadcast) | that user only |
| `team:{teamId}` | `tie`, `lineup`, `squad`, `access`, `fee` | the teams RPCs, `submit-lineup`, `razorpay-webhook` | the team's owner (`owns_team`) and organisers. Never the other team's lineup before the start |
| `organiser:today`, `organiser:entries` | `board`, `referee`, `needs_you`, `activity`, `review`, `payment`, `refund`, `enquiry` | `day-board` inputs, `audit_log` inserts, the entries and payments functions, `scoring.heartbeat` | organisers only |

`api.realtime.onStatus` maps the socket's open, close and error events, plus the browser's online and offline events, to `connected`, `reconnecting` and `offline`. That state drives the referee's offline strip.

### Storage buckets

Photos are resized on the device first (`src/api/media/resize.ts`) and uploaded through Edge Function `media-upload`. It checks the type, the size and the first bytes, re-encodes the image (which strips EXIF and GPS data, SEC-13), writes the object and inserts the `media` row (`src/api/supabase/media.ts`).

| Bucket | Path | Write | Read |
|---|---|---|---|
| `tournament-media` | `tournaments/{tournamentId or draft clientId}/{mediaId}.{ext}` | organisers | anyone once the tournament is published; organisers always |
| `squad-photos` | `teams/{teamId}/{mediaId}.{ext}` | the team's owner (access on), organisers | anyone |
| `entry-photos` (private) | `players/{playerId}/{mediaId}.{ext}` | the player, organisers | the player and organisers, through signed URLs only |

Every bucket takes only JPEG, PNG and WebP, up to 8 MB (`MEDIA_MAX_BYTES`). Storage answers 415 and 413 for anything else, which map to `unsupported_type` and `too_large`. The schema file has the bucket rows and the `storage.objects` policy drafts.

### Razorpay: the webhook is the source of truth

1. `entries.create` (or `payments.createOrder` for a retry or a team fee) calls Edge Function `create-order`. It takes the amount from the entry's or team's fee in the database, never from the request. It creates the Razorpay order with the key secret, and keeps one open order per entry.
2. The browser opens Razorpay Checkout with the key id and the order id, with the chosen method (UPI, card or net banking) preselected (L-14).
3. `payments.pay` sends Checkout's answer to `verify-payment`, which checks the HMAC-SHA256 of `order_id|payment_id` with the key secret. It only reports: the web app then reads the order again. It never marks anything paid. The contract needs the three Razorpay fields in `PayInput` first (SEC-24).
4. Edge Function `razorpay-webhook` verifies `X-Razorpay-Signature` over the raw body with the webhook secret. It checks the order, amount and currency against the stored order and records the event id in `razorpay_events`, so a repeated delivery does nothing. Then it inserts the `payments` row once (unique `gateway_payment_id`), moves the entry on (state machine 5), and queues the receipt and the GST invoice in `outbox`. This is the **only** place an entry becomes paid.
5. Refunds: `process-refund` calls Razorpay with the refund id as the idempotency key. The webhook's refund event sets the refund to `processed` and raises `payments.refunded_paise`.

In the Razorpay dashboard, point the webhook at `https://<project>.supabase.co/functions/v1/razorpay-webhook` and subscribe to the payment, order and refund events the function handles. The gateway fee estimate shown to organisers (2% plus 18% GST on the fee, D-E09) comes from `settings.payments`, not from Razorpay.

### Keep `docs/api-contract.md` in step

`docs/api-contract.md` is generated from `src/contract/**`, `src/api/client.ts` and the comments in `src/api/supabase/**`. Do not edit it by hand.

```bash
npm run docs:api       # node scripts/gen-api-contract.mjs
```

Run it after any change to a schema, a method, or a stub comment. `src/api/__tests__/contract.test.ts` fails while the file is stale. If the real backend differs from what a stub comment says (another table, an RPC instead of a view), correct the comment as you implement the method, then regenerate. A contract change lands in the schema, `client.ts`, the mock, the stub and the doc together, adding first (CLAUDE.md rule 3). Keep `docs/supabase-schema.sql` matching the real migrations, or replace it with a pointer to them.

## Where to read more

| File | What |
|---|---|
| `docs/decisions.md` | Locked decisions (L), resolved contradictions (C), build decisions (D) |
| `docs/api-contract.md` | Every method and channel, with shapes, access and backend plan (generated) |
| `docs/state-machines.md` | The six state machines the backend must keep |
| `docs/security-review.md` | Findings, and the must-do list before go-live |
| `docs/supabase-schema.sql` | Draft Postgres schema with RLS policy drafts |
| `docs/third-party-accounts.md` | Every account Flexon must open and own |
| `docs/open-questions.md` | Every question still open, with the default the build uses |
| `docs/diagrams/architecture.md`, `docs/diagrams/data-model.md` | Architecture and data model (Mermaid) |
| `docs/rules/rules-analysis.md` | The official rules, and what FLEXON models |
| `src/api/mock/README.md`, `src/api/hooks/README.md`, `src/storage/README.md` | How the mock, the hooks and storage work |
