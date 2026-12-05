// Builds the two FLEXON PDFs in the handover's design (style.css):
//   docs/FLEXON-Organiser-Guide.pdf     step-by-step organiser tutorial, with marked screenshots (img/NN-*.png)
//   docs/FLEXON-Progress-Report.pdf     what is built and live, how it was verified, and what is left
// Run: node docs/pdf/build.mjs   (needs playwright-core and Chrome; screenshots come from the tutorial run)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const DATE = "5 Dec 2026";
// The production checks of 5 Dec 2026 (id, statement, pass, evidence), recorded by the verification run.
const CHECKS = JSON.parse(readFileSync(join(here, "verification.json"), "utf8"));
const SITE = "https://www.flexonventures.in";

const cover = (title, sub, paras) => `<section class="cover"><div class="ball"><i style="top:56mm;left:16mm"></i><i style="top:74mm;left:40mm"></i><i style="top:40mm;left:44mm"></i><i style="top:88mm;left:70mm"></i></div>
<img class="logo" src="img/flexon-logo.jpg" alt="FLEXON Ventures"><h1>${title}</h1><p class="sub">${sub}</p>${paras}<div class="brand">FLEXON · The sports ecosystem</div></section>`;
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="style.css"></head><body>${body}</body></html>`;
const fig = (img, cap, cls = "") => `<figure class="${cls}"><img src="img/${img}.png" alt=""><figcaption>${cap}</figcaption></figure>`;
const pair = (a, b, cap) => `<figure class="pair"><img src="img/${a}.png" alt=""><img src="img/${b}.png" alt=""></figure><figcaption style="margin:-3mm 0 5mm">${cap}</figcaption>`;
const steps = (list) => list.map((s, i) => `<div class="step"><div class="n">${i + 1}</div><div class="t">${s}</div></div>`).join("");
const note = (html, warn = false) => `<div class="note${warn ? " warn" : ""}">${html}</div>`;

// ---------------------------------------------------------------------------------------------- the guide
const guide = page("FLEXON organiser guide", [
  cover("FLEXON web app: organiser guide", "Run a tournament from start to finish, step by step", `
<p>${DATE} · for the FLEXON organiser (admin)</p>
<p><strong>What this is.</strong> A simple walk-through of everything the organiser does in the FLEXON web app: set up the courts and referee PINs, create a tournament, take entries, make the draw and the schedule, run match day with the referees, correct a score, and finish with results. Every screenshot is the real web app; the red rings and numbered arrows show exactly where to tap.</p>
<p><strong>How to use it.</strong> Follow the parts in order the first time. Later, jump to the part you need: each one stands alone.</p>
<p><strong>Where.</strong> <code>${SITE}/organiser</code> on a laptop (best) or a phone. Players use <code>${SITE}/play</code>; referees use <code>${SITE}/ref</code>.</p>`),

  `<h1 class="part">Contents</h1><ol class="toc">
<li>Before you start: the four views and who uses them</li><li>Log in</li><li>Find your way around</li><li>Courts, referees and PINs</li>
<li>Create a tournament (the six-step wizard)</li><li>Open the tournament and share the entry link</li><li>Entries: at the desk and online</li>
<li>Close entries and make the draw</li><li>Build and publish the schedule</li><li>Match day: call and start a match</li><li>The referee scores on court</li>
<li>Live everywhere: what players and visitors see</li><li>Correct a result</li><li>Finish: results, champions and history</li>
<li>The FLEXON home, sliding text and enquiries</li><li>Log out, and when something goes wrong</li></ol>
<h2>The flow at a glance</h2>
<table><tr><th>Step</th><th>Where</th><th>What happens for everyone else</th></tr>
<tr><td>1. Courts and PINs</td><td>Setup → Courts and referees</td><td>Each referee can log in to their court</td></tr>
<tr><td>2. Create and publish</td><td>Tournaments → New</td><td>The tournament appears on FLEXON PLAY with Enter</td></tr>
<tr><td>3. Entries</td><td>Tournament → Players, and Entries</td><td>Players get an entry and an alert</td></tr>
<tr><td>4. Close entries, draw</td><td>Tournament → Overview, Draw</td><td>Groups and bracket appear on PLAY</td></tr>
<tr><td>5. Schedule</td><td>Tournament → Schedule</td><td>Players see their match times and courts</td></tr>
<tr><td>6. Match day</td><td>Today</td><td>Courts go live; scores move on PLAY as the referee taps</td></tr>
<tr><td>7. Results</td><td>Match control, Overview</td><td>Standings, bracket and champions update</td></tr></table>`,

  `<h1 class="part">1. Before you start</h1>
<p>FLEXON is one web app with four views. You, the organiser, run everything from the organiser view; the others follow your changes live, with no reload.</p>
<table><tr><th>View</th><th>Address</th><th>Who</th><th>How they log in</th></tr>
<tr><td>Organiser</td><td><code>/organiser</code></td><td>You (FLEXON)</td><td>Work email and password</td></tr>
<tr><td>Referee</td><td><code>/ref</code></td><td>One referee per court</td><td>Court number and the 4-digit PIN you set</td></tr>
<tr><td>FLEXON PLAY</td><td><code>/play</code></td><td>Players and visitors</td><td>Email, then a 6-digit code (no login needed to watch)</td></tr>
<tr><td>Team owner</td><td><code>/owner</code></td><td>League team captains</td><td>Email on their player profile, then a code</td></tr></table>
${note("<strong>Good to know.</strong> Everything you do is saved at once and written to the activity log (History), so every change can be traced. Only an organiser can correct a result, and each correction keeps its reason.")}`,

  `<h1 class="part">2. Log in</h1>
${steps(["Open <code>" + SITE + "/organiser</code>. Keep <span class=\"box\">Organiser</span> selected.", "Type the work email <code>info@flexonventures.in</code> <strong>(1)</strong> and your password <strong>(2)</strong>.", "Press <strong>Log in</strong> <strong>(3)</strong>. You land on <strong>Today</strong>."])}
${fig("01-login", "The organiser log in: email (1), password (2), Log in (3).")}
${note("Forgot the password, or want another organiser added? Ask the platform administrator: organiser logins are set on the server, not on this screen.")}`,

  `<h1 class="part">3. Find your way around</h1>
<p>The side rail (a tab bar at the bottom on a phone) has four places:</p>
<ul><li><strong>Today</strong>: the day's courts, what to start next, what needs you.</li><li><strong>Tournaments (1)</strong>: create and run tournaments.</li><li><strong>Entries (2)</strong>: approve entries, refunds, places taken. A red number means something waits for you.</li><li><strong>Setup (3)</strong>: courts and referee PINs, live streams, the FLEXON home, sliding text and enquiries.</li></ul>
${fig("02-today-empty", "Today, before any tournament: four free courts and nothing waiting.")}`,

  `<h1 class="part">4. Courts, referees and PINs</h1>
<p>Do this once before match day. Each court has a referee and a 4-digit PIN; the referee uses that PIN to score only their own court.</p>
${steps(["Go to <strong>Setup</strong> and open <strong>Courts and referees</strong> <strong>(1)</strong>. <strong>Live streams</strong> <strong>(2)</strong> takes a YouTube link per court.", "On a court, press <strong>New PIN</strong> <strong>(1)</strong>. The web app makes a strong PIN and shows it <em>once</em>: write it down or tell the referee.", "Use <strong>Edit referee</strong> to put the referee's name and mobile. <strong>Add a court</strong> <strong>(2)</strong> adds more courts; <strong>Print QR</strong> gives a sign for the court that opens its PIN screen.", "A new PIN logs out any referee on that court at once (use it if a PIN leaks)."])}
${fig("03-setup", "Setup: Courts and referees (1), Live streams (2).")}
${fig("04-courts", "Courts and referees: New PIN (1) for each court, Add a court (2).")}
${note("Easy-to-guess PINs (1234, 0000, 1111) are refused. Five wrong PINs lock that court on that phone for a while; other phones and the live session keep working.")}`,

  `<h1 class="part">5. Create a tournament</h1>
<p>Tournaments → <strong>New</strong> opens a six-step wizard. Your progress is kept if you leave and come back.</p>
${fig("05-tournaments-empty", "Tournaments: press New (1) to start.")}
<h2>Step 1 · Type</h2>${steps(["Choose <strong>Singles</strong>, <strong>Doubles</strong> or <strong>League</strong> (teams with owners and lineups) <strong>(1)</strong>.", "Press <strong>Continue</strong> <strong>(2)</strong>."])}
${fig("06-wizard-type", "Step 1: pick the type, then Continue.")}
<h2>Step 2 · Details</h2>${steps(["Type the <strong>name</strong> <strong>(1)</strong>, the <strong>start and end dates</strong> <strong>(2)</strong>, the venue and the number of <strong>courts</strong> <strong>(3)</strong>.", "Add a cover photo and gallery if you have them (optional; otherwise the court art shows)."])}
${fig("07-wizard-details", "Step 2: name, dates and courts.")}
<h2>Step 3 · Categories</h2>${steps(["Each category is one competition: Men's doubles, Women's doubles, Mixed and so on.", "Set its <strong>limit</strong> (places), <strong>fee</strong> in rupees (0 for free), who may enter (men, women, mixed, open), and optional rating ceiling or age group."])}
${fig("08-wizard-categories", "Step 3: categories with places, fee and eligibility.")}
<h2>Step 4 · Format and scoring</h2>${steps(["Pick the stage: <strong>groups then knockout</strong>, <strong>round robin</strong> or <strong>knockout</strong> <strong>(1)</strong>.", "Scoring <strong>(2)</strong>: games, points (11, 15, 21), win by 2 or golden point, time-outs, third place, match length and rest. The defaults follow the official rulebook."])}
${fig("09-wizard-format", "Step 4: stage (1) and scoring (2).")}
<h2>Step 5 · Registration form</h2>${steps(["Set each field to <strong>Required</strong>, <strong>Optional</strong> or <strong>Not asked</strong> <strong>(1)</strong>, and add your own questions.", "Set the entry dates, approval (automatic or you approve), waitlist when full, and the refund policy. <strong>Preview the form</strong> shows exactly what a player sees."])}
${fig("10-wizard-form", "Step 5: the entry form and entry controls.")}
<h2>Step 6 · Review and publish</h2>${steps(["Check the summary; <strong>Edit</strong> jumps back to any step.", "Press <strong>Publish</strong>. The tournament appears on FLEXON PLAY straight away, with its Enter button."])}
${fig("11-wizard-review", "Step 6: review, then Publish.")}
${note("Online payment is being connected to Razorpay. Until then, make categories free (fee 0) or take entries at the desk marked paid.", true)}`,

  `<h1 class="part">6. Open and share</h1>
${steps(["In <strong>Tournaments</strong>, press the tournament's tile <strong>(1)</strong>.", "The <strong>Overview</strong> tab shows the six steps of a tournament; <em>only the next step has a button</em> <strong>(1)</strong>. The tabs <strong>(1)</strong> are one per job: Overview, Registration, Players, Draw, Schedule.", "Open <strong>Registration</strong> and press <strong>Copy link</strong> <strong>(1)</strong> (or Share on WhatsApp) to send the entry link to players. The QR code opens the same page."])}
${fig("12-tournaments", "Tournaments: the new tournament with its next step.")}
${fig("13-overview", "Overview: the tabs and the six-step progress.")}
${fig("14-registration", "Registration: entry counts, the form, and the public link to share.")}`,

  `<h1 class="part">7. Entries</h1>
<h2>Online</h2><p>Players open the link, choose a category, fill in the form, confirm their email with a code, add a partner (or ask you for one) and enter. With automatic approval they are in at once; with "I approve each" they wait in <strong>Entries → To review</strong>.</p>
${fig("32-entries", "Entries: money tiles, places taken, and the To review list (1) with Approve and Reject.")}
<h2>At the desk</h2>
${steps(["Open the tournament → <strong>Players</strong> → <strong>Add entry</strong>.", "Type both players' names and mobiles <strong>(1)</strong>, tick <strong>Paid at the desk</strong> if they paid <strong>(2)</strong>, and press <strong>Add the entry</strong> <strong>(3)</strong>.", "The list <strong>(1)</strong> shows every entry by category, with its seed and status. <strong>Edit</strong> changes a partner, moves an entry to the waitlist or withdraws it with a refund."])}
${fig("15-desk-entry", "Add an entry at the desk: names and mobiles (1), Paid at the desk (2), Add the entry (3).")}
${fig("16-players", "Players: every entry, by category.")}
${note("Players who asked for a partner show under <strong>Partner requests</strong>: pick two and press Pair. Check-in on match day is on Today.")}`,

  `<h1 class="part">8. Close entries and make the draw</h1>
${steps(["On <strong>Overview</strong>, press <strong>Close entries</strong> <strong>(1)</strong> when you are ready (entries also close by themselves at the closing date).", "Open <strong>Draw</strong>. Choose the number of groups and how many go through, then <strong>Make the draw</strong> <strong>(1)</strong>.", "Check the groups <strong>(1)</strong>. To swap two entries, press one and then the other. <strong>Generate again</strong> makes a new draw.", "Press <strong>Confirm the draw</strong> <strong>(2)</strong>. The groups and the bracket appear on FLEXON PLAY."])}
${fig("17-close-entries", "Overview: the next step is Close entries.")}
${fig("18-draw-generate", "Draw: choose groups and qualifiers, then Make the draw.")}
${fig("19-draw-confirm", "The draw: check the groups, swap if needed, then Confirm.")}`,

  `<h1 class="part">9. Build and publish the schedule</h1>
${steps(["Open <strong>Schedule</strong>. Choose the first match time, match length and rest, then <strong>Build schedule</strong> <strong>(1)</strong>.", "Check the order of play. <strong>Move</strong> on any slot changes its time or court; a clash is flagged before you save.", "Press <strong>Publish schedule</strong> <strong>(1)</strong>. Players see their times and courts and get an alert."])}
${fig("20-schedule-build", "Schedule: first match time, length and rest, then Build.")}
${fig("21-schedule-publish", "The built schedule: Publish to send it to players.")}`,

  `<h1 class="part">10. Match day: call and start</h1>
${steps(["Open <strong>Today</strong>. Every court shows at a glance <strong>(1)</strong>: free, called, live or waiting to be confirmed, with the score and referee.", "<strong>Up next</strong> <strong>(2)</strong> lists the next matches; <strong>Start on Court N</strong> starts one on a free court.", "Open a match (Manage) for <strong>match control</strong>: <strong>Call to court</strong> <strong>(1)</strong> alerts the players; <strong>Move</strong> <strong>(2)</strong> changes time or court; Walkover and late-arrival forfeits are here too.", "<strong>Check-in</strong> on Today marks who has arrived at the desk."])}
${fig("22-today-day", "Today on match day: the court board (1) and Up next (2).")}
${fig("23-match-call", "Match control: Call to court (1), Move (2), walkover and history.")}
${note("<strong>Needs you</strong> on Today warns about anything waiting: a walkover that is due, a referee offline, an entry to review, a missing lineup.")}`,

  `<h1 class="part">11. The referee scores on court</h1>
<p>Give each referee their court number and PIN (part 4). On their phone:</p>
${steps(["Open <code>" + SITE + "/ref</code>, pick the court <strong>(1)</strong>, type the PIN and press <strong>Start scoring</strong> <strong>(2)</strong>.", "The pre-match check confirms the court, both sides, the format and the first server; then <strong>Start</strong>.", "Tap the half of the court whose side won the rally. Serve, server number and the score call follow the official rules. <strong>Undo</strong> takes back the last tap.", "At the end, <strong>slide to confirm</strong> locks the result. The next match on that court shows."])}
<figure class="pair"><img src="img/24-ref-login.png" alt=""><img src="img/26-ref-scorer.png" alt=""></figure><figcaption style="margin:-3mm 0 5mm">Referee log in (court and PIN) and the scorer: tap the side that won each rally.</figcaption>
${fig("25-ref-check", "The court waiting for its match, before the organiser opens scoring.", "phone")}
${note("No signal? Taps are saved on the phone and sent when it comes back. As organiser you can also score from Today: <strong>Score</strong> on a live court opens the same scorer.")}`,

  `<h1 class="part">12. Live everywhere</h1>
<p>As the referee taps, the score moves within about two seconds on Today, on the public match centre and on the Play home, with no reload.</p>
${fig("27-today-live", "Today: the live score from the referee on Court 1.")}
${fig("28-public-match", "FLEXON PLAY match centre: score, momentum, stats and scorecard. Players follow matches here.")}
${pair("29-public-tournament", "30-public-play", "The public tournament page and the Play home with On court now.")}`,

  `<h1 class="part">13. Correct a result</h1>
<p>If a score was entered wrongly (a referee mistake or a data-entry mismatch), only the organiser can correct it.</p>
${steps(["Open the match from Today or the Schedule (match control).", "Press <strong>Correct the result</strong>, type the right games and a <strong>reason</strong>.", "Save. Standings, the bracket and the public views update at once; the change and its reason are kept in History."])}
${fig("31-correct", "Match control of a completed match: Correct the result, with its history beside it.")}`,

  `<h1 class="part">14. Finish</h1>
${steps(["When the last match is confirmed, the Overview's next step is <strong>Publish results</strong>: press it to record the champions and mark the tournament completed.", "<strong>History</strong> (Overview) lists every change with who and when; <strong>Export entries</strong> downloads a CSV; printable sheets give the draw and the schedule by court.", "<strong>Send an announcement</strong> reaches every entered player and follower as an alert."])}
${fig("36-overview-after", "The tournament after match day: progress, results and history.")}`,

  `<h1 class="part">15. The FLEXON home, sliding text and enquiries</h1>
<h3>FLEXON home</h3><p>Setup → <strong>FLEXON home</strong>: the four businesses on the front page. <strong>Edit</strong> <strong>(1)</strong> changes a business's line, picture or status (Open now, Taking enquiries, Coming soon); the arrows change the order. FLEXON PLAY always stays first.</p>
${fig("33-home-editor", "The FLEXON home editor.")}
<h3>Sliding text</h3><p>Setup → <strong>Sliding text</strong>: the ticker along the bottom of the home. Switch each automatic fact on or off (live courts, matches today, upcoming, entries open) and add your own messages with optional dates.</p>
${fig("34-ticker", "Sliding text: facts and your own messages.")}
<h3>Enquiries</h3><p>Setup → <strong>Enquiries</strong>: messages from the Builds, Events and Venues pages, newest first, with a "new" flag.</p>
${fig("35-enquiries", "Enquiries from the FLEXON home.")}`,

  `<h1 class="part">16. Log out, and when something goes wrong</h1>
<p><strong>Log out</strong> is at the top right of the organiser view (and in Setup). On FLEXON PLAY, the round initials button opens <strong>Me</strong>, which says who is logged in and has <strong>Log out</strong>.</p>
<table><tr><th>If…</th><th>Do this</th></tr>
<tr><td>A referee cannot log in</td><td>Check the court number; after five wrong PINs that phone waits a few minutes. Set a New PIN if needed.</td></tr>
<tr><td>A player did not get the email code</td><td>Ask them to check spam, wait for the resend timer, then Resend. Codes come from no-reply@flexonventures.in.</td></tr>
<tr><td>A score is wrong</td><td>Part 13: Correct the result, with a reason.</td></tr>
<tr><td>A match must move</td><td>Match control → Move (time and court). Players and followers are alerted.</td></tr>
<tr><td>Rain or light stops play</td><td>Match control → Suspend; Resume later keeps the score.</td></tr>
<tr><td>A player is late</td><td>Match control after Call: game forfeit at 10 minutes, match forfeit at 15 (official rule).</td></tr></table>
${note("WhatsApp codes and online payment are switched off until Meta verification and Razorpay are complete; email codes and desk entries work now.", true)}`,
].join("\n"));

// ---------------------------------------------------------------------------------------------- the report
const done = (rows) => `<table><tr><th>Area</th><th>What is done</th><th>Status</th></tr>${rows.map(([a, b, s = "live"]) => `<tr><td>${a}</td><td>${b}</td><td class="${s === "live" ? "ok" : "pending"}">${s === "live" ? "Live" : s}</td></tr>`).join("")}</table>`;
const commits = [
  ["2026-11-17 to 11-29", "Earlier Next.js platform: schema and RLS, 22 tournament formats, WhatsApp OTP, console, registration, ecosystem home (now retired)"],
  ["efabbef · 3 Dec", "Organiser frontend added from the IV-AI flexon-frontend"],
  ["beaae42 · 9d5ec9c · 3 Dec", "Interim console: Matchday, Review, referee scorer; admin-only login"],
  ["bfbc775 to 1fe5fb1 · 3 Dec", "Interim console in the organiser design, its backend, phone layout"],
  ["1259393 · 5 Dec", "The handover frontend live on the production backend (engine, store, API, live adapter)"],
  ["6e1117f · 5 Dec", "Resend email codes, organiser password login, captain email login, official logo and link previews"],
  ["6335719 · 5 Dec", "WhatsApp codes off until Meta verification; dummy data removed (backed up)"],
  ["dc4e069 · 5 Dec", "Me view for organisers, referees and owners: who is logged in, open your view, log out"],
  ["34419ce · 5 Dec", "Fix: dynamic pages (tournament, match, player, referee court) render again"],
];
const report = page("FLEXON progress report", [
  cover("FLEXON web app: progress report", "Production · the handover frontend live on a real backend", `
<p>${DATE} · living document</p>
<p><strong>What this is.</strong> The record of the work since the handover of prototype 1: what is built and live at <code>www.flexonventures.in</code>, how it was verified, and what is left. It follows the handover document's structure and design.</p>
<p><strong>In one line.</strong> Every view of the approved prototype now runs in production on the live database: organiser, referee, FLEXON PLAY, team owner and the FLEXON home, with the prototype's own rules and role checks running on the server.</p>`),

  `<h1 class="part">Contents</h1><ol class="toc"><li>Final results</li><li>Part 1. What is built and live</li><li>Part 2. How it works</li><li>Part 3. Verification</li><li>Part 4. Pending and open items</li><li>Part 5. Accounts, settings and actions for FLEXON</li><li>Appendix. Change log</li></ol>
<h2>Final results</h2>
<table><tr><th>Check</th><th>Result</th><th>Where</th></tr>
<tr><td>Production deploy</td><td class="ok">Live</td><td>www.flexonventures.in, flexonventures.vercel.app (Vercel, Mumbai)</td></tr>
<tr><td>Matchday end to end</td><td class="ok">28 of 28 steps pass</td><td>Real API and live database: organiser login, publish, desk entries, close, draw, schedule, court PIN, call, referee login and scoring, live view, confirm, standings, correction, history</td></tr>
<tr><td>Design</td><td class="ok">The approved artifacts, unchanged</td><td>The IV-AI static export itself; no screen redrawn</td></tr>
<tr><td>Email codes</td><td class="ok">Sending</td><td>Resend from no-reply@flexonventures.in, domain verified; branded template with the logo</td></tr>
<tr><td>Organiser login</td><td class="ok">Live</td><td>info@flexonventures.in with password (scrypt hash)</td></tr>
<tr><td>Data</td><td class="ok">Clean</td><td>Demo data removed (backed up); production starts empty</td></tr>
<tr><td>Unit tests (Next app)</td><td class="ok">42 of 42</td><td>npm test</td></tr><tr><td>Production checks</td><td class="ok">29 of 29</td><td>Part 3, run 5 Dec 2026 07:40–08:05 UTC</td></tr></table>`,

  `<h1 class="part">Part 1. What is built and live</h1>
<p>FLEXON is one web app on one domain. The front end is the IV-AI <code>flexon-frontend</code> (the two review artifacts: the user view and the organiser console), built for production and served by Next.js on Vercel. Its backend runs the prototype's own handlers over the live database.</p>
<h2>Views</h2>${done([
  ["FLEXON home <code>/</code>", "Serve intro, four businesses with pictures and loops, live sliding text, enquiry band; Builds, Events, Venues"],
  ["FLEXON PLAY <code>/play</code>", "Home, matches, tournaments, match centre, players, rules guide, entering (5 steps), alerts, Me"],
  ["Organiser <code>/organiser</code>", "Today court board, match control, six-step wizard, overview and tabs, draw, schedule, league, entries and money, setup, home editor, ticker, enquiries"],
  ["Referee <code>/ref</code>", "Court + PIN login, pre-match check, rally scoring by the official rules, undo, time-outs, penalties, offline queue, slide to confirm"],
  ["Team owner <code>/owner</code>", "Next tie, lineup window, squad, fixtures and table"],
])}
<h2>Platform</h2>${done([
  ["Backend engine", "The prototype's 156 API methods run on the server with input and output schemas, access rules and the six state machines (server/engine.ts → lib/fx/engine.mjs)"],
  ["Store", "Postgres cells (fx_cells, fx_meta, fx_events) with atomic commits and optimistic concurrency (fx_commit); every server catches up by revision"],
  ["API", "/api/v1/rpc for every method; /api/v1/events for realtime (updates within about 2 seconds); session in an httpOnly cookie"],
  ["Logins", "Players and captains: email code (Resend, Supabase fallback). Organiser: email + password. Referee: court + HMAC-hashed PIN, CSPRNG new PINs, lockouts"],
  ["Captain email login", "By the email on the player profile that carries the registered, proven mobile; a self-typed mobile never grants access"],
  ["Branding", "Official logo in favicon, PWA and apple icons, link previews (Open Graph, Twitter, 1200×630) and the email template"],
  ["Domain", "www.flexonventures.in on Vercel; flexonventures.in redirects to www (permanent 308, HTTPS)"],
  ["Security headers", "The export's Content-Security-Policy with script hashes, HSTS, nosniff, no framing"],
])}`,

  `<h1 class="part">Part 2. How it works</h1>
<table><tr><th>Piece</th><th>Where</th><th>What it does</th></tr>
<tr><td>Front end</td><td><code>flexon-frontend/</code></td><td>The approved Expo app. Built with <code>EXPO_PUBLIC_API_ADAPTER=live</code>; <code>scripts/sync-fx.mjs</code> copies the export into <code>public/</code> with its routes and policy</td></tr>
<tr><td>Live adapter</td><td><code>src/api/live</code></td><td>Every method is one call to <code>/api/v1/rpc</code>; realtime polls <code>/api/v1/events</code></td></tr>
<tr><td>Engine</td><td><code>server/engine.ts</code></td><td>Runs a call: input schema, the clock's own work, access, handler, output schema, commit or roll back. No demo seed, real clock, ticker off</td></tr>
<tr><td>Store and commits</td><td><code>lib/fx/store.ts</code>, migration <code>20261205000001_fx_store</code></td><td>Cells in Postgres; one atomic commit per call; a conflict reruns the call on the newer store</td></tr>
<tr><td>Delivery</td><td><code>lib/fx/deliver.ts</code>, <code>email.ts</code></td><td>Login codes after commit: Resend email (branded); WhatsApp when switched on</td></tr>
<tr><td>Organiser login</td><td><code>/api/v1/organiser-login</code></td><td>Checks the password, then runs the engine's own organiser login</td></tr>
<tr><td>Branding</td><td><code>scripts/brand-fx.mjs</code></td><td>Icons and link-preview tags from the official logo</td></tr></table>
<h2>Update procedure</h2><ol><li>Front end change: build the export with the live adapter, run <code>node scripts/sync-fx.mjs</code>, commit and push.</li><li>Rules or handler change: <code>node flexon-frontend/scripts/build-engine.mjs</code>, then push.</li><li><code>main</code> deploys production; <code>dev</code> is the preview.</li></ol>`,

  `<h1 class="part">Part 3. Verification</h1>
<h2>Matchday on production (28 of 28)</h2>
<table><tr><th>#</th><th>Step</th><th>Result</th></tr>${[
  "Organiser logs in with email + password", "Organiser session", "Publish a tournament with the wizard's own payload", "Desk entry 1", "Desk entry 2", "Desk entry 3", "Close entries", "Draw generated", "Draw confirmed", "Schedule built", "Schedule published", "Court 1 PIN set", "Matches listed", "Match called to court", "Referee logs in with court + PIN", "Referee starts the match", "Referee claims the scorer", "Referee scores rallies", "Organiser court board shows the live court", "Visitor sees the live match", "Rules engine ends the match", "Referee confirms the result", "Visitor sees standings", "Organiser corrects the result", "Visitor sees the corrected score", "Public tournament page", "History logged", "Test tournament cancelled",
].map((s, i) => `<tr><td>${i + 1}</td><td>${s}</td><td class="ok">Pass</td></tr>`).join("")}</table>
<p>The test ran on the live site and database with a throwaway tournament; the store was restored to its exact earlier state afterwards.</p>
<h2>Production checks (29 of 29)</h2><p>Run on 5 Dec 2026, 07:40 to 08:05 UTC, against www.flexonventures.in with real sessions; data-changing checks used a throwaway tournament and the store was restored exactly afterwards.</p>
<table><tr><th>#</th><th>Statement checked</th><th>Result</th><th>Evidence</th></tr>${CHECKS.map(([id, c, p, e]) => `<tr><td>${id}</td><td>${c}</td><td class="${p ? "ok" : "pending"}">${p ? "Pass" : "Fail"}</td><td style="font-size:8pt">${String(e).replace(/</g, "&lt;")}</td></tr>`).join("")}</table>
<h2>Test suites</h2><table><tr><th>Suite</th><th>Result</th></tr>
<tr><td>Next.js app unit tests</td><td class="ok">42 of 42</td></tr>
<tr><td>Frontend unit tests (full run)</td><td class="pending">1,135 to 1,144 of 1,151: 3 suites need the reference/ folder (not in this copy); 2 hooks suites time out under the full run and pass alone (25 of 25); the 2 suites the production change touched were updated and pass (67 of 67)</td></tr>
<tr><td>Frontend lint</td><td class="pending">5 errors: 1 missing reference folder, 4 Windows-only file-name casing</td></tr>
<tr><td>Playwright end-to-end suite</td><td class="pending">Not run against production</td></tr></table>
<h2>Declaration</h2><p>The work listed as live in this report is built, deployed to production on 5 Dec 2026 and verified as recorded above. Items listed as pending are not done; online payment and WhatsApp codes are switched off and are not declared as working.</p>
<p style="margin-top:8mm">Prepared by: the FLEXON engineering build · 5 Dec 2026</p><p style="margin-top:8mm">Accepted for FLEXON Ventures: ______________________ &nbsp; Signature: ______________________ &nbsp; Date: ____________</p>`,

  `<h1 class="part">Part 4. Pending and open items</h1>
<table><tr><th>Item</th><th>Why</th><th>Needs</th></tr>
<tr><td class="pending">WhatsApp codes</td><td>Switched off: Meta business verification and a permanent access token pending</td><td>FLEXON: Meta verification, permanent token; then switch the channel on</td></tr>
<tr><td class="pending">Online payment (Razorpay)</td><td>payments.pay, refunds and team fees answer "being connected"</td><td>Razorpay account (KYC, GSTIN), keys; the create-order, verify and webhook functions</td></tr>
<tr><td class="pending">Partner confirmation by link</td><td>Needs a WhatsApp-proven mobile</td><td>WhatsApp on; until then the organiser pairs at the desk</td></tr>
<tr><td class="pending">Email for info@flexonventures.in</td><td>The domain has no MX records, so that inbox receives nothing</td><td>Google Workspace MX record in DNS</td></tr>
<tr><td class="pending">Web push and install prompt</td><td>Not built in prototype 1 (NEW-011, NEW-012)</td><td>Decision and build</td></tr>
<tr><td class="pending">Login codes stored readable</td><td>The store keeps codes in plain form (service key only)</td><td>Hash codes at rest (handover SEC list)</td></tr>
<tr><td class="pending">Photos in the database</td><td>Uploaded photos are kept as data in the store</td><td>Move to a storage bucket</td></tr>
<tr><td class="pending">Realtime</td><td>Polling, about 2 seconds</td><td>Supabase Realtime channels for instant updates</td></tr>
<tr><td class="pending">Hidden admin URL</td><td>ADMIN_SECRET_PATH is not set in Vercel</td><td>Set it if the organiser view should sit behind a secret path</td></tr>
<tr><td class="pending">Founder questionnaire</td><td>Handover part 3 answers (fees, refunds, GSTIN, rating formula, copy)</td><td>FLEXON's founder</td></tr></table>`,

  `<h1 class="part">Part 5. Accounts, settings and actions</h1>
<table><tr><th>Account or setting</th><th>State</th><th>Action</th></tr>
<tr><td>Vercel (team kendu-technology)</td><td>Deploys main and dev from GitHub</td><td>Connect the team to Claude if it should manage it directly</td></tr>
<tr><td>Supabase</td><td>Live database and auth</td><td><strong>Rotate the keys and database password that were shared in chat</strong></td></tr>
<tr><td>Resend</td><td>Domain verified; sending</td><td><strong>Rotate the API key shared in chat</strong>; store it in integration settings</td></tr>
<tr><td>Organiser login</td><td>info@flexonventures.in, temporary password</td><td>Change the password</td></tr>
<tr><td>Domain (Squarespace DNS)</td><td>Apex and www to Vercel</td><td>Add Google MX for email</td></tr>
<tr><td>Meta WhatsApp</td><td>Verification pending</td><td>Provide the permanent token when verified</td></tr>
<tr><td>Razorpay</td><td>Not connected</td><td>Account and keys</td></tr>
<tr><td>Backup of old demo data</td><td><code>backups/old-system-2026-12-05.json</code> (local, not in git)</td><td>Keep or delete</td></tr></table>`,

  `<h1 class="part">Appendix. Change log</h1><table><tr><th>Commit</th><th>Change</th></tr>${commits.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>`,
].join("\n"));

const footer = (label) => `<div style="width:100%;font:7.5pt 'Instrument Sans',Arial,sans-serif;color:#9a9c96;padding:0 16mm;display:flex;justify-content:space-between"><span>${label}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
for (const [name, html, label] of [["FLEXON-Organiser-Guide", guide, "FLEXON web app · organiser guide"], ["FLEXON-Progress-Report", report, "FLEXON web app · progress report"]]) {
  const file = join(here, `${name}.html`);
  writeFileSync(file, html);
  const p = await browser.newPage();
  await p.goto(pathToFileURL(file).href, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: join(here, "..", `${name}.pdf`), format: "A4", printBackground: true, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: footer(label), preferCSSPageSize: true });
  await p.close();
  console.log(`built docs/${name}.pdf`);
}
await browser.close();
