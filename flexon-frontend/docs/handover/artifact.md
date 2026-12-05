# Publishing the review release as a claude.ai artifact (D-27)

The review release is the real web app on the demo backend (the mock adapter), packed into **one file**:

**`dist-artifact/index.html`: this file is the page.** Nothing else is published. It holds the JavaScript, the styles, the five fonts (base64) and the few images inline, and fetches nothing.

## Build it

From `flexon-frontend/` (PowerShell or bash):

```
node scripts/build-artifact.mjs
```

It makes a single-page export with the mock (`FLEXON_WEB_OUTPUT=single`, read by `app.config.js`; the normal `npm run build:web` stays a static export), then writes `dist-artifact/index.html` and prints its size (about 4.7 MB; the limit is 16 MB). `--keep` keeps the intermediate export in `dist-artifact-spa/`.

## Prove it before publishing

```
npx playwright test -c playwright.artifact.config.ts --workers=1
```

This serves the file as the artifact frame does (`scripts/serve-artifact.mjs`: wrapped in a document skeleton, at `http://127.0.0.1:4961/x/y/z/index.html`, under the CSP `default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src https://www.youtube-nocookie.com`, every other path a 404). At 390 and 1440 px it checks that home loads, Play opens, a live match updates by itself, the Demo dock logs in as the organiser, the court 1 referee scores a rally, and the team owner submits a lineup, with no console error and no failed request. Screenshots go to `docs/evidence/SYS-artifact/`.

## Publish

1. Open claude.ai, start a chat and ask for a new **HTML artifact**.
2. Paste the **whole content of `dist-artifact/index.html`** as the artifact's content, exactly as it is. Do not add `<!doctype>`, `<html>`, `<head>` or `<body>`: the host wraps the file in its own document. The file starts with `<title>FLEXON</title>`, the viewport meta and the styles, then `<div id="root">`, a small boot script and the bundle.
3. Keep the artifact **private**. Share it only with reviewers.

## Opening a view directly

The frame serves the page from a path the web app does not know, and a reload of a deep path is not served. So the boot script always starts the router at `/`, or at the view a plain `#name` asks for:

| Hash | View |
|---|---|
| (none), `#home` | FLEXON home |
| `#play`, `#matches`, `#tournaments`, `#players` | Play home, matches, tournaments, players |
| `#player` | Play home (log in from Me) |
| `#organiser` | Organiser log in |
| `#ref`, `#referee` | Referee login (court and PIN) |
| `#owner`, `#captain` | Team owner log in |
| `#builds`, `#events`, `#venues` | The information views |
| `#tools` | FLEXON home, with the Demo dock in that tab only |

D-30: the role links show **no Demo dock**; each role signs in by its real flow, with the labelled code or PIN helper (no SMS, WhatsApp or email is sent). All links are the same page, so every tab shares one demo backend: what the organiser changes shows in the player's, referee's and owner's tabs. Open `#tools` in a tab to get the **Demo** button there (bottom left; in the header on the referee's scorer). "Be someone" logs in as a visitor, Aarav Sen (player, or owner of Salt Lake Smashers), the organiser S. Mukherjee or a court's referee. "Go to" lists every view. "Matchday controls" pause or play the live ticker, play 5 rallies, move the clock on 30 minutes and reset the demo to 12:06 PM on matchday 3.

## What the demo keeps

The demo backend keeps its data in the browser (IndexedDB, else memory). A reload starts again from where the reviewer left off; **Reset the demo** goes back to the start. Nothing is sent to anyone and no money moves.

## Limits of the artifact viewer
The claude.ai artifact viewer gives pages no download permission, so exports (CSV, calendar files, receipts) do nothing inside it; they work in the real deploy. A reload starts again at the link's view (the data is kept). Separate artifacts do not share data; all role links are the same page so they do.

## Shareable user and admin builds (5 Dec 2026)
`ARTIFACT_SCOPE=user DIST_DIR=dist-artifact-user node scripts/build-artifact.mjs` builds the user view (home, Play, Builds, Events, Venues, player and captain; `#organiser`, `#referee` and `#tools` fall back to home). `ARTIFACT_SCOPE=admin DIST_DIR=dist-artifact-admin node scripts/build-artifact.mjs` builds the admin view (opens on the organiser login; `#referee` for the scorer; public hashes fall back to the organiser). Published: user https://claude.ai/artifact/P2KYSkUBBkAjjosvTnQcdQ, admin https://claude.ai/artifact/NiTaEfrMvTRPSZENXPmPCo. They are separate artifacts, so they do not share data: an organiser change in the admin link does not show in the user link. For changes to flow between roles, use the single all-roles link (D-30).
