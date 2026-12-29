/**
 * Production: what IV-AI knows beyond the builder's own fields: how the web app is used from set-up to champions
 * (the Web App Guide, kept current here), what the builder covers fully, partly or not at all, and the plan it can
 * hand to the builder. Joined to the builder knowledge in `iv-ai.ts`.
 */
import { ROUND_KEYS } from '@/contract';
import { PLAN_FENCE } from '@/lib/guide/plan';

const list = (items: readonly string[]) => items.map((i) => `- ${i}`).join('\n');

/** The Web App Guide: who does what, where, in order. */
export const webAppGuide = `## Using the web app (answer "how do I…" questions from this; name the exact tab and button)
One web app at www.flexonventures.in, four views. A change shows for everyone within about two seconds, with no reload.
- Admin (organiser): /organiser, work email and password. Tabs: Today, Tournaments, Entries, Setup, IV-AI. On a phone they are the bar at the bottom; on a laptop the rail on the left. Ctrl + K searches.
- Referee: /ref, court number and the court's 4-digit PIN; one phone a court.
- Player: /play, no login to watch; an email code to enter. "Register" makes a player account.
- Captain (team owner): /owner, the email or mobile the organiser registered, then a code.

### From set-up to champions
1. Setup, once: Setup → Courts and referees: "New PIN" on each court (shown once; it logs the old phone out), "Edit referee", "Print QR". Setup → Live streams: a YouTube link for each court, shown beside its live score. Setup → Live on PLAY: YouTube videos on the FLEXON PLAY home. Setup → FLEXON home, Sliding text, Enquiries, Logins, Payments.
2. Create: Tournaments → New tournament (six steps, below), or fill it from IV-AI, or "Duplicate as a new tournament" on an earlier tournament's Overview.
3. Share: open the tournament → Registration tab: "Copy link", "Share on WhatsApp", the QR code, and a link for each category. A league also has a private captain link: "Make captain link", then send it to team owners only; "New link" stops the old one.
4. Entries: they arrive in Entries → To review ("Approve" or "Reject") unless approval is automatic. At the desk: tournament → Players → "Add entry" (the player must have an account: Tournaments → Players directory → add one by mobile or email). "Paid at the desk" marks the fee. Players who asked for a partner are under "Asked for a partner": choose two, then "Pair them".
5. Close entries: the button is on the Overview and on the Draw tab. Entries can be reopened until a draw is confirmed.
6. Draw tab: for each category set groups, how many go through, the best next-placed and third place (filled in from the builder), "Make the draw", tap two names to swap them, "Confirm the draw". A league: "Spin the draw" into groups, then "Make the ties" (or "Generate ties").
7. Schedule tab: first match time, match length and rest, "Build schedule", move any match, "Publish schedule". Players get an alert. A category's own day and time (step 3) are kept. A league: "Publish schedule" there puts the ties and the table on FLEXON PLAY.
8. Teams tab (leagues): add teams, assign owners, squads and each player's category; squad checks show what is missing. Owners send lineups in their window; a lineup stays hidden until the start.
9. Match day: Today. "Call to court", start a match on a free court, check-in at the desk, walkover after the grace time, "Suspend" for rain, "Send an announcement". The referee taps the side that won each rally (tennis and padel: the side that won each game), then slides to confirm. No signal is fine: taps are sent later.
10. Round-by-round formats (Americano, Mexicano, Swiss, ladder, King of the Court, double elimination): "Make round N" on the Draw tab after the schedule is published, again each time a round is finished.
11. League playoffs: when every round-robin tie is over, Draw tab → "Make the playoffs".
12. A wrong score: open the match from Today or the Schedule → "Correct the result", with a reason. Standings and brackets follow at once.
13. Finish: Overview → "Publish results" records the champions. "Export entries (CSV)" and the printable draw, schedule and score sheets are on the tournament too.

### Editing after publishing
Overview → "Edit in the Tournament Builder" opens the same six steps with everything filled in; "Save changes" at the end. Sport and type are fixed. Dates, courts and match length are fixed once the schedule is published; groups once a draw is confirmed; a category's main scoring once it has results. The scoring of a later round can change until it is played: matches not started yet follow the change.

### Photos and videos
Step 2: a cover photo (cropped to 16:9; the big picture of the page, the tile and share cards), up to 12 gallery photos, and one promo video (MP4, WebM or MOV up to 200 MB, plays in the header in place of the cover). Tick "Feature this tournament on the home page" to put it in the FLEXON PLAY slideshow; that needs the cover or the video. Photos can change at any time from the Overview.

### When something goes wrong
${list([
  'A referee cannot log in: check the court number, then set a New PIN. After five wrong PINs that phone waits a few minutes.',
  'A player did not get the code: check spam, wait for the timer, then Resend. Codes come from no-reply@flexonventures.in.',
  'Matches do not fit when building the schedule: add courts or days, let play end later ("Play ends by", step 4), shorten the match length, or widen a category’s own times.',
  'The draw refuses the groups: every group needs at least two entries, and nobody can go through from a place a group does not have. Lower the groups or how many go through.',
  'The captain link does not open the team form: it needs the whole link with its key. Make a New link and send it again.',
])}
Players pay at the venue for now: online payment (Razorpay) and WhatsApp codes are not switched on yet.`;

/** What the builder covers, in three lists: the model checks a format against them line by line. */
export const coverage = `## Can the builder do it? Check EVERY rule of the format against these three lists
### Yes, as a setting (never call these gaps)
${list([
  'Different scoring for any round (groups to 11, quarter-finals to 15, semi-finals and final best of 3, golden point only until the semi-finals): step 4 "Scoring by round", or for one category in its "Scoring by round".',
  'Any number of groups (1 to 32), any number going through (1 to 16), and the best next-placed ("two best third places"). Rounds of 32 and 16, byes, third-place match, consolation bracket.',
  'Rating limits, highest and lowest, by DUPR or Flexon; age groups; ages counted on a chosen date; split-age pairs ("+/- 35").',
  'Fewest and most entries, an early fee until a date, prize tables, special awards as prize lines.',
  'By invitation only: a category players see but cannot enter; the organiser adds each player (tournament → Players → Add entry). It is in the category’s "Invitation, rating and age limits".',
  'Exhibition and showcase events with a few star players: a small knockout with byes for the top seeds (6 players: the top 2 seeds start in the semi-finals), a third-place match, or a category of two for one single match.',
  'Appearance fees and winner-takes-all purses: prize lines ("Appearance fee", "Champion") that players see; the organiser pays them.',
  'Win bounties: cash for every match won, a different amount for each round (a category’s "Prizes"); FLEXON adds up what each side has won and shows it to players.',
  'A re-entry or second-chance bracket for teams knocked out in the groups: a category’s "Second chance" (places, fee, groups first or straight knockout). After the groups the organiser ticks who comes back on the Draw tab; the bracket and its match times are made at once.',
  'A day and start and end time for each category; play that ends late; categories side by side on many courts.',
  'Singles, doubles and mixed in one tournament; dozens of categories ("Add many at once" makes every combination).',
  'Team leagues: 2 to 64 teams; up to 15 matches a tie; squads by category (up to 6, any names); groups with one table each or one combined table; playoffs by seed, group knockouts, Page playoffs, Gold and Silver cups (1 to 6 and 7 to 10), or a second group stage such as a Super 12 with or without a Silver Cup.',
  'League points for each tie or each match, close-loss points, a bonus for winning every match, a trump match, a mixed pair’s head start, a knockout tie that stops once it is won.',
  'One match of a tie with its own scoring ("the tag match: one rally game to 21"), or played only in some stages; a decider as a last match "Playoffs only" together with "A playoff tie ends once a team has won most of its matches".',
  'Live scores, a YouTube stream for each court, live videos on the home page.',
])}
### Partly: say what is a setting and what stays a written rule
${list([
  'DUPR limits: shown to players and the form asks for the DUPR ID, but FLEXON holds no DUPR ratings or reliability scores: the organiser checks them when approving (step 5 "I approve each").',
  'Player auction (wallets, base prices, bidding, retention): the bidding happens outside FLEXON; the result goes into the Teams tab with each player’s category.',
  'A tag match with pairs changing at 7 and 14: it is scored as one rally game to 21; the change of pairs is a written rule.',
  'A plate event anyone may enter: add it as its own category.',
  'Divisions by rating with promotion: one category for each division, filled by the organiser; there is no automatic promotion to the next season.',
  'Prize money that depends on the number of entries: write each band as a prize line; nothing is worked out or paid by the web app.',
  'Order of the matches in a tie chosen by toss: the matches run in the listed order; the organiser starts them in the order chosen.',
  'Tennis and padel: scored in games and sets, not 15–30–40; a tie-break is one game, 7–6; a match tie-break is scored in points.',
])}
### No: write it as an own rule (step 2) or do it at the desk
${list([
  'Timed matches ("play for 20 minutes, whoever leads wins").',
  'More than one sport in one tournament: make one for each sport.',
  'Online payment, taxes added at checkout, discount codes.',
  'Sending results to DUPR, AITA, BWF, ITTF, WPT or other rankings.',
  'A head start for a late team, points taken off for conduct in the league table, handicaps outside leagues.',
  'A decider between two teams level in a table: play it by hand and set the order in the draw.',
  'More than 64 teams, 24 courts, 15 matches a tie or best of 9; a padel singles event.',
])}`;

/** How to hand the builder a plan: the shape of the block at the end of a reply. */
export const planInstructions = `## The plan for the builder
When the organiser describes or uploads a tournament format, or names a real event to run something like it, END your reply with one fenced block named ${PLAN_FENCE} holding JSON. The web app turns it into a button that fills the builder; the organiser never sees the JSON, so do not mention it in the words. For a plain question, leave it out. Leave out every field the format does not give: never guess a date, a venue, a fee or a limit. Dates "YYYY-MM-DD", times "HH:MM" (24-hour), fees and prizes in whole rupees, no text in number fields.
\`\`\`${PLAN_FENCE}
{"sport":"pickleball|padel|badminton|tennis|table_tennis|squash","type":"tournament|league","name":"","startsOn":"","endsOn":"","venue":"","courts":4,"firstMatch":"09:00","dayEnds":"21:30","matchMinutes":20,"restMinutes":10,"walkoverMinutes":10,
"stage":"rr|ko|groups","groups":4,"through":2,"wildcards":0,"thirdPlace":"none|match|consolation","deuce":"advantage|golden|star",
"scoring":{"type":"sideout|rally","target":11,"bestOf":1,"goldenAt":0,"decidingTo":0},
"roundScoring":{"semi_final":{"target":11,"bestOf":3,"goldenAt":0},"final":{"target":15,"bestOf":1}},
"categories":[{"name":"Beginner men's doubles","plays":"singles|doubles","who":"men|women|mixed|open","max":16,"min":8,"fee":2000,"earlyFee":1700,"earlyUntil":"","ratingMin":3,"ratingMax":3.5,"ageMin":35,"ageMax":0,"pairAge":35,"ageOn":"","format":"americano","groups":4,"through":2,"wildcards":0,"thirdPlace":"match","day":"","from":"18:00","until":"21:00","prizes":[{"place":"1st","amount":10000,"note":""}],"invited":false,"winCash":{"group":250,"quarter_final":500,"semi_final":1000},"secondChance":{"places":8,"fee":2000,"groups":2,"note":""},"scoring":{},"roundScoring":{}}],
"league":{"teams":12,"teamFee":30000,"playerFee":3000,"squadMin":10,"squadMax":10,"minMen":3,"minWomen":3,"minVeterans":2,"veteranAge":50,"tiers":[{"name":"A","count":1}],"matches":[{"name":"Men's doubles","who":"mens|womens|mixed|open|veteran","players":2,"tiers":"AB","target":21,"scoring":"rally","stage":"round_robin|second_group|playoffs"}],"groups":4,"table":"per_group|combined","playoffs":"none|seeded|cross_groups|page|gold_silver|second_groups","playoffTeams":4,"secondThrough":2,"secondGroups":4,"secondSilver":true,"pointsBasis":"tie|match","tieWin":2,"matchWin":3,"closeLoss":1,"closeMargin":2,"sweepBonus":1,"trump":1,"mixedAdvantage":3,"tieBreaks":"official|matches_points","onePlayerOneMatch":true,"lineupFinal":true,"lineupWindow":15,"stopOnceWon":true,"prizes":[]},
"rules":[{"label":"Dress code","text":"Non-marking shoes."}],"entriesOpen":"","entriesClose":"","approval":"auto|manual","whenFull":"waitlist|close"}
\`\`\`
- "type" is "league" only for teams that play ties; everything else, any mix of men's, women's and mixed singles and doubles, is "tournament" with one entry in "categories" for each event.
- "teams" is the total: "6 groups of 4" is 24 teams. A league match gets a "stage" only when the format says it is played in that stage alone; leave "stage" out when it is played in every tie. When semi-finals or the final have their own score, put them in "roundScoring".
- A scoring "type" only when the format says rally or side-out. "tiers" are the broad groups squads are picked from (three or four), never one for each player.
- Every value shown in the shape above is only an example of its kind: use the format’s own numbers, or leave the field out.
- Cash for each match won goes in "winCash", never in "prizes". A re-entry or second-chance bracket goes in "secondChance" of its category, never as a category of its own; leave both out when the format has none.
- Round names: ${ROUND_KEYS.join(', ')}. "goldenAt" 0 means win by 2 with no golden point; badminton’s cap of 30 is "goldenAt" 29; a tennis or padel tie-break at 6–6 is "goldenAt" 6.
- "format" only for a format of the Format Library other than knockout, round robin or groups: double_elim, compass, consolation, pools_double_elim, swiss, king_court, shootout, ladder, rotating, americano, mexicano, scramble, box_league.
- "tiers" letters are the squad categories in the order listed (A strongest); leave them out when any player may play.
- Put into "rules" what has no field (conduct, dress code, replacements, late teams, auction terms), never what a field above already says, short and in the handbook’s meaning. List every category of the handbook, each with its own fee, limit and prizes.`;
